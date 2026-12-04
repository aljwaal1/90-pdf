/**
 * Validate Signature Processor
 * Extracts and validates digital signatures from PDFs.
 */
import forge from 'node-forge';
import type { ExtractedSignature, SignatureValidationResult } from '@/types/digital-signature';

/**
 * Extract all signatures from a PDF
 */
export function extractSignatures(pdfBytes: Uint8Array): ExtractedSignature[] {
  const signatures: ExtractedSignature[] = [];
  const pdfString = new TextDecoder('latin1').decode(pdfBytes);

  const rangePattern = /\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g;
  for (const match of pdfString.matchAll(rangePattern)) {
    const byteRange = match.slice(1).map(Number);
    const [, firstLength, lastStart] = byteRange;
    if (!isValidByteRange(byteRange, pdfBytes.length)) continue;
    // The CMS value must be in the actual ByteRange gap. Nearby text may
    // belong to another signature, annotation, or an ordinary page stream.
    const hex = pdfString.slice(firstLength, lastStart)
      .match(/^<([0-9A-Fa-f\s]+)>$/)?.[1]?.replace(/\s/g, '');
    if (!hex || hex.length % 2 !== 0 || hex.length > 1024 * 1024) continue;
    signatures.push({ index: signatures.length, contents: hexToBytes(hex), byteRange });
  }

  return signatures;
}

/**
 * Validate a single signature
 */
export function validateSignature(
  signature: ExtractedSignature,
  pdfBytes: Uint8Array,
  trustedCert?: forge.pki.Certificate
): SignatureValidationResult {
  const result: SignatureValidationResult = {
    signatureIndex: signature.index,
    isValid: false,
    signerName: 'Unknown',
    issuer: 'Unknown',
    validFrom: new Date(0),
    validTo: new Date(0),
    isExpired: false,
    isSelfSigned: false,
    isTrusted: false,
    algorithms: { digest: 'Unknown', signature: 'Unknown' },
    serialNumber: '',
    byteRange: signature.byteRange,
    coverageStatus: 'unknown',
    reason: signature.reason,
    location: signature.location,
    contactInfo: signature.contactInfo,
  };

  try {
    if (!isValidByteRange(signature.byteRange, pdfBytes.length)) {
      throw new Error('Invalid PDF signature byte range.');
    }
    const [first, firstLength, lastStart, lastLength] = signature.byteRange;
    const cmsGap = uint8ArrayToBinaryString(pdfBytes.subarray(firstLength, lastStart))
      .match(/^<([0-9a-fA-F\s]+)>$/)?.[1]?.replace(/\s/g, '');
    if (!cmsGap || cmsGap.toLowerCase() !== bytesToHex(signature.contents)) {
      throw new Error('Signature is not the CMS embedded in the signed PDF.');
    }

    const derBuffer = forge.util.createBuffer(uint8ArrayToBinaryString(signature.contents));
    // node-forge accepts an options object; its declarations currently only
    // expose the older boolean overload. Remaining CMS placeholder padding
    // must contain zeroes, not a second embedded object.
    const asn1 = forge.asn1.fromDer(derBuffer, { strict: true, parseAllBytes: false } as unknown as boolean);
    if (/[^\x00]/.test(derBuffer.bytes())) throw new Error('Unexpected data after CMS signature.');
    const envelope = children(asn1);
    if (getOid(envelope[0]) !== '1.2.840.113549.1.7.2') throw new Error('Unsupported CMS content type.');
    const signedData = children(children(envelope[1])[0]);
    const dataType = children(signedData[2]);
    if (dataType.length !== 1 || getOid(dataType[0]) !== '1.2.840.113549.1.7.1') {
      throw new Error('Only detached PDF approval signatures are verified.');
    }
    const signers = children(signedData[signedData.length - 1]);
    if (signers.length !== 1) throw new Error('Unsupported number of CMS signers.');
    const signer = children(signers[0]);
    const identifier = children(signer[1]);
    if (identifier.length !== 2) throw new Error('Unsupported CMS signer identifier.');

    const message = forge.pkcs7.messageFromAsn1(asn1) as unknown as { certificates?: forge.pki.Certificate[] };
    const signerSerial = normalizeSerial(asn1Bytes(identifier[1]));
    const issuer = forge.asn1.toDer(identifier[0]).getBytes();
    const signerCert = message.certificates?.find(cert => {
      const tbs = children(children(forge.pki.certificateToAsn1(cert))[0]);
      const hasVersion = tbs[0]?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC;
      return normalizeSerial(forge.util.hexToBytes(cert.serialNumber)) === signerSerial &&
        forge.asn1.toDer(tbs[hasVersion ? 3 : 2]).getBytes() === issuer;
    });
    if (!signerCert) throw new Error('Certificate for this CMS signer was not found.');

    const digestOid = getOid(children(signer[2])[0]);
    const digestBuilders: Record<string, () => forge.md.MessageDigest> = {
      '2.16.840.1.101.3.4.2.1': () => forge.md.sha256.create(),
      '2.16.840.1.101.3.4.2.2': () => forge.md.sha384.create(),
      '2.16.840.1.101.3.4.2.3': () => forge.md.sha512.create(),
    };
    const createDigest = digestBuilders[digestOid];
    if (!createDigest) throw new Error('Unsupported or weak CMS digest algorithm.');
    const contentDigest = createDigest();
    for (const part of [pdfBytes.subarray(first, firstLength), pdfBytes.subarray(lastStart, lastStart + lastLength)]) {
      for (let i = 0; i < part.length; i += 8192) {
        contentDigest.update(uint8ArrayToBinaryString(part.subarray(i, i + 8192)));
      }
    }
    const calcDigest = contentDigest.digest().getBytes();

    let signatureIndex = 3;
    let inputDigest = calcDigest;
    const attributes = signer[3];
    if (attributes?.tagClass === forge.asn1.Class.CONTEXT_SPECIFIC && attributes.type === 0) {
      signatureIndex++;
      const entries = children(attributes).map(children);
      const messageDigests = entries.filter(entry => getOid(entry[0]) === '1.2.840.113549.1.9.4');
      const contentTypes = entries.filter(entry => getOid(entry[0]) === '1.2.840.113549.1.9.3');
      if (messageDigests.length !== 1 || children(messageDigests[0][1]).length !== 1 ||
          asn1Bytes(children(messageDigests[0][1])[0]) !== calcDigest) {
        throw new Error('The signed digest does not match the PDF bytes.');
      }
      if (contentTypes.length !== 1 || getOid(children(contentTypes[0][1])[0]) !== '1.2.840.113549.1.7.1') {
        throw new Error('Invalid signed CMS content type.');
      }
      const der = forge.asn1.toDer(forge.asn1.create(
        forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, children(attributes),
      )).getBytes();
      inputDigest = createDigest().update(der).digest().getBytes();
    }
    const signatureOid = getOid(children(signer[signatureIndex])[0]);
    const rsaHash: Record<string, string> = {
      '1.2.840.113549.1.1.11': '2.16.840.1.101.3.4.2.1',
      '1.2.840.113549.1.1.12': '2.16.840.1.101.3.4.2.2',
      '1.2.840.113549.1.1.13': '2.16.840.1.101.3.4.2.3',
    };
    if (signatureOid !== '1.2.840.113549.1.1.1' && rsaHash[signatureOid] !== digestOid) {
      throw new Error('Unsupported CMS signature algorithm.');
    }
    const publicKey = signerCert.publicKey as forge.pki.rsa.PublicKey;
    if (typeof publicKey.verify !== 'function' ||
        !publicKey.verify(inputDigest, asn1Bytes(signer[signatureIndex + 1]))) {
      throw new Error('The PDF cryptographic signature did not verify.');
    }

    const subjectCN = signerCert.subject.getField('CN');
    const subjectO = signerCert.subject.getField('O');
    const subjectE = signerCert.subject.getField('E') || signerCert.subject.getField('emailAddress');
    const issuerCN = signerCert.issuer.getField('CN');
    const issuerO = signerCert.issuer.getField('O');

    result.signerName = (subjectCN?.value as string) ?? 'Unknown';
    result.signerOrg = subjectO?.value as string | undefined;
    result.signerEmail = subjectE?.value as string | undefined;
    result.issuer = (issuerCN?.value as string) ?? 'Unknown';
    result.issuerOrg = issuerO?.value as string | undefined;
    result.validFrom = signerCert.validity.notBefore;
    result.validTo = signerCert.validity.notAfter;
    result.serialNumber = signerCert.serialNumber;

    const now = new Date();
    result.isExpired = now > result.validTo || now < result.validFrom;
    result.isSelfSigned = signerCert.isIssuer(signerCert);

    result.isTrusted = !result.isExpired && !!trustedCert &&
      forge.pki.certificateToPem(trustedCert) === forge.pki.certificateToPem(signerCert);

    result.algorithms = {
      digest: getDigestAlgorithmName(digestOid),
      signature: getSignatureAlgorithmName(signatureOid),
    };

    if (signature.signingTime) {
      result.signatureDate = new Date(signature.signingTime);
    }

    result.coverageStatus = lastStart + lastLength === pdfBytes.length ? 'full' : 'partial';
    result.isValid = true; // Integrity only; trust and document coverage are separate.
  } catch (e) {
    result.errorMessage = e instanceof Error ? e.message : 'Failed to parse signature';
  }

  return result;
}

/**
 * Validate all signatures in a PDF
 */
export async function validatePdfSignatures(
  pdfBytes: Uint8Array,
  trustedCert?: forge.pki.Certificate
): Promise<SignatureValidationResult[]> {
  const signatures = extractSignatures(pdfBytes);
  return signatures.map(sig => validateSignature(sig, pdfBytes, trustedCert));
}

/**
 * Convert Uint8Array to binary string without stack overflow
 */
function uint8ArrayToBinaryString(bytes: Uint8Array): string {
  const CHUNK_SIZE = 8192;
  let result = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    result += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return result;
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

function isValidByteRange(range: number[], size: number): boolean {
  const [offset, firstLength, lastStart, lastLength] = range;
  return range.length === 4 && range.every(Number.isSafeInteger) && offset === 0 &&
    firstLength > 0 && lastStart > firstLength && lastLength > 0 &&
    lastStart + lastLength <= size && lastStart - firstLength <= 1024 * 1024;
}

function children(node: forge.asn1.Asn1): forge.asn1.Asn1[] {
  if (!node || !Array.isArray(node.value)) throw new Error('Malformed CMS ASN.1 sequence.');
  return node.value as forge.asn1.Asn1[];
}

function asn1Bytes(node: forge.asn1.Asn1): string {
  if (!node || typeof node.value !== 'string') throw new Error('Malformed CMS ASN.1 value.');
  return node.value;
}

function getOid(node: forge.asn1.Asn1): string {
  return forge.asn1.derToOid(asn1Bytes(node));
}

function normalizeSerial(serial: string): string {
  return forge.util.bytesToHex(serial).replace(/^(?:00)+/, '');
}

function bytesToHex(bytes: Uint8Array): string {
  return forge.util.bytesToHex(uint8ArrayToBinaryString(bytes));
}

const DIGEST_ALGORITHMS: Record<string, string> = {
  '1.2.840.113549.2.5': 'MD5',
  '1.3.14.3.2.26': 'SHA-1',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
};

const SIGNATURE_ALGORITHMS: Record<string, string> = {
  '1.2.840.113549.1.1.1': 'RSA',
  '1.2.840.113549.1.1.5': 'RSA with SHA-1',
  '1.2.840.113549.1.1.11': 'RSA with SHA-256',
  '1.2.840.113549.1.1.12': 'RSA with SHA-384',
  '1.2.840.113549.1.1.13': 'RSA with SHA-512',
  '1.2.840.10045.2.1': 'ECDSA',
  '1.2.840.10045.4.3.2': 'ECDSA with SHA-256',
  '1.2.840.10045.4.3.3': 'ECDSA with SHA-384',
  '1.2.840.10045.4.3.4': 'ECDSA with SHA-512',
};

function getDigestAlgorithmName(oid: string): string {
  return DIGEST_ALGORITHMS[oid] || oid || 'Unknown';
}

function getSignatureAlgorithmName(oid: string): string {
  return SIGNATURE_ALGORITHMS[oid] || oid || 'Unknown';
}
