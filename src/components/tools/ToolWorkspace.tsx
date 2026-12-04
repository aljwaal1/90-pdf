'use client';

import dynamic from 'next/dynamic';
import { useLocale, useTranslations } from 'next-intl';

function ToolLoading() {
  const arabic = useLocale() === 'ar';
  return <p role="status" className="p-6 text-center">{arabic ? 'جارٍ تحميل الأداة…' : 'Loading tool…'}</p>;
}

const MergePDFTool = dynamic(() => import('@/components/tools/merge').then((mod) => mod.MergePDFTool), { ssr: false, loading: ToolLoading });
const SplitPDFTool = dynamic(() => import('@/components/tools/split').then((mod) => mod.SplitPDFTool), { ssr: false, loading: ToolLoading });
const DeletePagesTool = dynamic(() => import('@/components/tools/delete').then((mod) => mod.DeletePagesTool), { ssr: false, loading: ToolLoading });
const RotatePDFTool = dynamic(() => import('@/components/tools/rotate').then((mod) => mod.RotatePDFTool), { ssr: false, loading: ToolLoading });
const AddBlankPageTool = dynamic(() => import('@/components/tools/add-blank-page').then((mod) => mod.AddBlankPageTool), { ssr: false, loading: ToolLoading });
const ReversePagesTool = dynamic(() => import('@/components/tools/reverse').then((mod) => mod.ReversePagesTool), { ssr: false, loading: ToolLoading });
const NUpPDFTool = dynamic(() => import('@/components/tools/n-up').then((mod) => mod.NUpPDFTool), { ssr: false, loading: ToolLoading });
const AlternateMergeTool = dynamic(() => import('@/components/tools/alternate-merge').then((mod) => mod.AlternateMergeTool), { ssr: false, loading: ToolLoading });
const DividePagesTool = dynamic(() => import('@/components/tools/divide').then((mod) => mod.DividePagesTool), { ssr: false, loading: ToolLoading });
const CombineSinglePageTool = dynamic(() => import('@/components/tools/combine-single-page').then((mod) => mod.CombineSinglePageTool), { ssr: false, loading: ToolLoading });
const GridCombineTool = dynamic(() => import('@/components/tools/grid-combine').then((mod) => mod.GridCombineTool), { ssr: false, loading: ToolLoading });
const PosterizePDFTool = dynamic(() => import('@/components/tools/posterize').then((mod) => mod.PosterizePDFTool), { ssr: false, loading: ToolLoading });
const PDFMultiTool = dynamic(() => import('@/components/tools/pdf-multi-tool').then((mod) => mod.PDFMultiTool), { ssr: false, loading: ToolLoading });
const AddAttachmentsTool = dynamic(() => import('@/components/tools/add-attachments').then((mod) => mod.AddAttachmentsTool), { ssr: false, loading: ToolLoading });
const ExtractAttachmentsTool = dynamic(() => import('@/components/tools/extract-attachments').then((mod) => mod.ExtractAttachmentsTool), { ssr: false, loading: ToolLoading });
const ExtractImagesTool = dynamic(() => import('@/components/tools/extract-images').then((mod) => mod.ExtractImagesTool), { ssr: false, loading: ToolLoading });
const EditAttachmentsTool = dynamic(() => import('@/components/tools/edit-attachments').then((mod) => mod.EditAttachmentsTool), { ssr: false, loading: ToolLoading });
const ViewMetadataTool = dynamic(() => import('@/components/tools/view-metadata').then((mod) => mod.ViewMetadataTool), { ssr: false, loading: ToolLoading });
const EditMetadataTool = dynamic(() => import('@/components/tools/edit-metadata').then((mod) => mod.EditMetadataTool), { ssr: false, loading: ToolLoading });
const PDFsToZipTool = dynamic(() => import('@/components/tools/pdf-to-zip').then((mod) => mod.PDFsToZipTool), { ssr: false, loading: ToolLoading });
const ComparePDFsTool = dynamic(() => import('@/components/tools/compare-pdfs').then((mod) => mod.ComparePDFsTool), { ssr: false, loading: ToolLoading });
const EditPDFTool = dynamic(() => import('@/components/tools/edit-pdf').then((mod) => mod.EditPDFTool), { ssr: false, loading: ToolLoading });
const ImageToPDFTool = dynamic(() => import('@/components/tools/image-to-pdf').then((mod) => mod.ImageToPDFTool), { ssr: false, loading: ToolLoading });
const TextToPDFTool = dynamic(() => import('@/components/tools/text-to-pdf').then((mod) => mod.TextToPDFTool), { ssr: false, loading: ToolLoading });
const PSDToPDFTool = dynamic(() => import('@/components/tools/psd-to-pdf').then((mod) => mod.PSDToPDFTool), { ssr: false, loading: ToolLoading });
const JSONToPDFTool = dynamic(() => import('@/components/tools/json-to-pdf').then((mod) => mod.JSONToPDFTool), { ssr: false, loading: ToolLoading });
const FixPageSizeTool = dynamic(() => import('@/components/tools/fix-page-size').then((mod) => mod.FixPageSizeTool), { ssr: false, loading: ToolLoading });
const CompressPDFTool = dynamic(() => import('@/components/tools/compress').then((mod) => mod.CompressPDFTool), { ssr: false, loading: ToolLoading });
const SignPDFTool = dynamic(() => import('@/components/tools/sign').then((mod) => mod.SignPDFTool), { ssr: false, loading: ToolLoading });
const CropPDFTool = dynamic(() => import('@/components/tools/crop').then((mod) => mod.CropPDFTool), { ssr: false, loading: ToolLoading });
const OrganizePDFTool = dynamic(() => import('@/components/tools/organize').then((mod) => mod.OrganizePDFTool), { ssr: false, loading: ToolLoading });
const ExtractPagesTool = dynamic(() => import('@/components/tools/extract').then((mod) => mod.ExtractPagesTool), { ssr: false, loading: ToolLoading });
const BookmarkTool = dynamic(() => import('@/components/tools/bookmark').then((mod) => mod.BookmarkTool), { ssr: false, loading: ToolLoading });
const PageNumbersTool = dynamic(() => import('@/components/tools/page-numbers').then((mod) => mod.PageNumbersTool), { ssr: false, loading: ToolLoading });
const WatermarkTool = dynamic(() => import('@/components/tools/watermark').then((mod) => mod.WatermarkTool), { ssr: false, loading: ToolLoading });
const HeaderFooterTool = dynamic(() => import('@/components/tools/header-footer').then((mod) => mod.HeaderFooterTool), { ssr: false, loading: ToolLoading });
const InvertColorsTool = dynamic(() => import('@/components/tools/invert-colors').then((mod) => mod.InvertColorsTool), { ssr: false, loading: ToolLoading });
const BackgroundColorTool = dynamic(() => import('@/components/tools/background-color').then((mod) => mod.BackgroundColorTool), { ssr: false, loading: ToolLoading });
const StampsTool = dynamic(() => import('@/components/tools/stamps').then((mod) => mod.StampsTool), { ssr: false, loading: ToolLoading });
const RemoveAnnotationsTool = dynamic(() => import('@/components/tools/remove-annotations').then((mod) => mod.RemoveAnnotationsTool), { ssr: false, loading: ToolLoading });
const FormFillerTool = dynamic(() => import('@/components/tools/form-filler').then((mod) => mod.FormFillerTool), { ssr: false, loading: ToolLoading });
const FormCreatorTool = dynamic(() => import('@/components/tools/form-creator').then((mod) => mod.FormCreatorTool), { ssr: false, loading: ToolLoading });
const RemoveBlankPagesTool = dynamic(() => import('@/components/tools/remove-blank-pages').then((mod) => mod.RemoveBlankPagesTool), { ssr: false, loading: ToolLoading });
const PDFToImageTool = dynamic(() => import('@/components/tools/pdf-to-image').then((mod) => mod.PDFToImageTool), { ssr: false, loading: ToolLoading });
const PDFToGreyscaleTool = dynamic(() => import('@/components/tools/pdf-to-greyscale').then((mod) => mod.PDFToGreyscaleTool), { ssr: false, loading: ToolLoading });
const PDFToJSONTool = dynamic(() => import('@/components/tools/pdf-to-json').then((mod) => mod.PDFToJSONTool), { ssr: false, loading: ToolLoading });
const OCRPDFTool = dynamic(() => import('@/components/tools/ocr').then((mod) => mod.OCRPDFTool), { ssr: false, loading: ToolLoading });
const LinearizePDFTool = dynamic(() => import('@/components/tools/linearize').then((mod) => mod.LinearizePDFTool), { ssr: false, loading: ToolLoading });
const PageDimensionsTool = dynamic(() => import('@/components/tools/page-dimensions').then((mod) => mod.PageDimensionsTool), { ssr: false, loading: ToolLoading });
const RemoveRestrictionsTool = dynamic(() => import('@/components/tools/remove-restrictions').then((mod) => mod.RemoveRestrictionsTool), { ssr: false, loading: ToolLoading });
const EncryptPDFTool = dynamic(() => import('@/components/tools/encrypt').then((mod) => mod.EncryptPDFTool), { ssr: false, loading: ToolLoading });
const DecryptPDFTool = dynamic(() => import('@/components/tools/decrypt').then((mod) => mod.DecryptPDFTool), { ssr: false, loading: ToolLoading });
const SanitizePDFTool = dynamic(() => import('@/components/tools/sanitize').then((mod) => mod.SanitizePDFTool), { ssr: false, loading: ToolLoading });
const FindAndRedactTool = dynamic(() => import('@/components/tools/find-and-redact').then((mod) => mod.FindAndRedactTool), { ssr: false, loading: ToolLoading });
const RedactPDFTool = dynamic(() => import('@/components/tools/redact').then((mod) => mod.RedactPDFTool), { ssr: false, loading: ToolLoading });
const FlattenPDFTool = dynamic(() => import('@/components/tools/flatten').then((mod) => mod.FlattenPDFTool), { ssr: false, loading: ToolLoading });
const RemoveMetadataTool = dynamic(() => import('@/components/tools/remove-metadata').then((mod) => mod.RemoveMetadataTool), { ssr: false, loading: ToolLoading });
const ChangePermissionsTool = dynamic(() => import('@/components/tools/change-permissions').then((mod) => mod.ChangePermissionsTool), { ssr: false, loading: ToolLoading });
const RepairPDFTool = dynamic(() => import('@/components/tools/repair').then((mod) => mod.RepairPDFTool), { ssr: false, loading: ToolLoading });
const TableOfContentsTool = dynamic(() => import('@/components/tools/table-of-contents').then((mod) => mod.TableOfContentsTool), { ssr: false, loading: ToolLoading });
const TextColorTool = dynamic(() => import('@/components/tools/text-color').then((mod) => mod.TextColorTool), { ssr: false, loading: ToolLoading });
const PDFToDocxTool = dynamic(() => import('@/components/tools/pdf-to-docx').then((mod) => mod.PDFToDocxTool), { ssr: false, loading: ToolLoading });
const PDFToPptxTool = dynamic(() => import('@/components/tools/pdf-to-pptx').then((mod) => mod.PDFToPptxTool), { ssr: false, loading: ToolLoading });
const PDFToExcelTool = dynamic(() => import('@/components/tools/pdf-to-excel').then((mod) => mod.PDFToExcelTool), { ssr: false, loading: ToolLoading });
const RotateCustomTool = dynamic(() => import('@/components/tools/rotate-custom/RotateCustomTool').then((mod) => mod.RotateCustomTool), { ssr: false, loading: ToolLoading });
const OverlayPDFTool = dynamic(() => import('@/components/tools/overlay/OverlayPDFTool').then((mod) => mod.OverlayPDFTool), { ssr: false, loading: ToolLoading });
const TimestampPDFTool = dynamic(() => import('@/components/tools/timestamp/TimestampPDFTool').then((mod) => mod.TimestampPDFTool), { ssr: false, loading: ToolLoading });
const AddPageLabelsTool = dynamic(() => import('@/components/tools/page-labels/AddPageLabelsTool').then((mod) => mod.AddPageLabelsTool), { ssr: false, loading: ToolLoading });
const WordToPDFTool = dynamic(() => import('@/components/tools/word-to-pdf').then((mod) => mod.WordToPDFTool), { ssr: false, loading: ToolLoading });
const ExcelToPDFTool = dynamic(() => import('@/components/tools/excel-to-pdf').then((mod) => mod.ExcelToPDFTool), { ssr: false, loading: ToolLoading });
const PPTXToPDFTool = dynamic(() => import('@/components/tools/pptx-to-pdf').then((mod) => mod.PPTXToPDFTool), { ssr: false, loading: ToolLoading });
const XPSToPDFTool = dynamic(() => import('@/components/tools/xps-to-pdf').then((mod) => mod.XPSToPDFTool), { ssr: false, loading: ToolLoading });
const RTFToPDFTool = dynamic(() => import('@/components/tools/rtf-to-pdf').then((mod) => mod.RTFToPDFTool), { ssr: false, loading: ToolLoading });
const EPUBToPDFTool = dynamic(() => import('@/components/tools/epub-to-pdf').then((mod) => mod.EPUBToPDFTool), { ssr: false, loading: ToolLoading });
const MOBIToPDFTool = dynamic(() => import('@/components/tools/mobi-to-pdf').then((mod) => mod.MOBIToPDFTool), { ssr: false, loading: ToolLoading });
const FB2ToPDFTool = dynamic(() => import('@/components/tools/fb2-to-pdf').then((mod) => mod.FB2ToPDFTool), { ssr: false, loading: ToolLoading });
const DJVUToPDFTool = dynamic(() => import('@/components/tools/djvu-to-pdf').then((mod) => mod.DJVUToPDFTool), { ssr: false, loading: ToolLoading });
const PDFToSVGTool = dynamic(() => import('@/components/tools/pdf-to-svg').then((mod) => mod.PDFToSVGTool), { ssr: false, loading: ToolLoading });
const PDFToMarkdownTool = dynamic(() => import('@/components/tools/pdf-to-markdown').then((mod) => mod.PDFToMarkdownTool), { ssr: false, loading: ToolLoading });
const DeskewPDFTool = dynamic(() => import('@/components/tools/deskew').then((mod) => mod.DeskewPDFTool), { ssr: false, loading: ToolLoading });
const PDFBookletTool = dynamic(() => import('@/components/tools/pdf-booklet').then((mod) => mod.PDFBookletTool), { ssr: false, loading: ToolLoading });
const RasterizePDFTool = dynamic(() => import('@/components/tools/rasterize').then((mod) => mod.RasterizePDFTool), { ssr: false, loading: ToolLoading });
const MarkdownToPDFTool = dynamic(() => import('@/components/tools/markdown-to-pdf').then((mod) => mod.MarkdownToPDFTool), { ssr: false, loading: ToolLoading });
const EmailToPDFTool = dynamic(() => import('@/components/tools/email-to-pdf').then((mod) => mod.EmailToPDFTool), { ssr: false, loading: ToolLoading });
const CBZToPDFTool = dynamic(() => import('@/components/tools/cbz-to-pdf').then((mod) => mod.CBZToPDFTool), { ssr: false, loading: ToolLoading });
const PDFToCBZTool = dynamic(() => import('@/components/tools/pdf-to-cbz/PDFToCBZTool').then((mod) => mod.PDFToCBZTool), { ssr: false, loading: ToolLoading });
const PDFToTIFFTool = dynamic(() => import('@/components/tools/pdf-to-tiff/PDFToTIFFTool').then((mod) => mod.PDFToTIFFTool), { ssr: false, loading: ToolLoading });
const PDFToPDFATool = dynamic(() => import('@/components/tools/pdf-to-pdfa').then((mod) => mod.PDFToPDFATool), { ssr: false, loading: ToolLoading });
const FontToOutlineTool = dynamic(() => import('@/components/tools/font-to-outline').then((mod) => mod.FontToOutlineTool), { ssr: false, loading: ToolLoading });
const ExtractTablesTool = dynamic(() => import('@/components/tools/extract-tables').then((mod) => mod.ExtractTablesTool), { ssr: false, loading: ToolLoading });
const OCGManagerTool = dynamic(() => import('@/components/tools/ocg-manager').then((mod) => mod.OCGManagerTool), { ssr: false, loading: ToolLoading });
const PDFReaderTool = dynamic(() => import('@/components/tools/pdf-reader').then((mod) => mod.PDFReaderTool), { ssr: false, loading: ToolLoading });
const DigitalSignPDFTool = dynamic(() => import('@/components/tools/digital-sign').then((mod) => mod.DigitalSignPDFTool), { ssr: false, loading: ToolLoading });
const ValidateSignatureTool = dynamic(() => import('@/components/tools/validate-signature').then((mod) => mod.ValidateSignatureTool), { ssr: false, loading: ToolLoading });
const AIPDFReflowerTool = dynamic(() => import('@/components/tools/ai-pdf-reflower/AIPDFReflowerTool').then((mod) => mod.AIPDFReflowerTool), { ssr: false, loading: ToolLoading });
const CitationLinkerTool = dynamic(() => import('@/components/tools/citation-linker/CitationLinkerTool').then((mod) => mod.CitationLinkerTool), { ssr: false, loading: ToolLoading });
const PDFVectorExtractorTool = dynamic(() => import('@/components/tools/vector-extractor/PDFVectorExtractorTool').then((mod) => mod.PDFVectorExtractorTool), { ssr: false, loading: ToolLoading });
const DeepSanitizeTool = dynamic(() => import('@/components/tools/deep-sanitize/DeepSanitizeTool').then((mod) => mod.DeepSanitizeTool), { ssr: false, loading: ToolLoading });
const BookletFoldingSimulatorTool = dynamic(() => import('@/components/tools/booklet-folding-simulator/BookletFoldingSimulatorTool').then((mod) => mod.BookletFoldingSimulatorTool), { ssr: false, loading: ToolLoading });
const PDFToSlideTool = dynamic(() => import('@/components/tools/pdf-to-slide/PDFToSlideTool').then((mod) => mod.PDFToSlideTool), { ssr: false, loading: ToolLoading });
const FormLogicDesignerTool = dynamic(() => import('@/components/tools/form-logic-designer/FormLogicDesignerTool').then((mod) => mod.FormLogicDesignerTool), { ssr: false, loading: ToolLoading });
const EinkOptimizerTool = dynamic(() => import('@/components/tools/eink-optimizer/EinkOptimizerTool').then((mod) => mod.EinkOptimizerTool), { ssr: false, loading: ToolLoading });
const CertCryptorTool = dynamic(() => import('@/components/tools/cert-cryptor/CertCryptorTool').then((mod) => mod.CertCryptorTool), { ssr: false, loading: ToolLoading });
const PassportIdComposerTool = dynamic(() => import('@/components/tools/passport-id-composer/PassportIdComposerTool').then((mod) => mod.PassportIdComposerTool), { ssr: false, loading: ToolLoading });
const AnnotationExporterTool = dynamic(() => import('@/components/tools/annotation-exporter/AnnotationExporterTool').then((mod) => mod.AnnotationExporterTool), { ssr: false, loading: ToolLoading });
const BatchWatermarkRemoverTool = dynamic(() => import('@/components/tools/batch-watermark-remover/BatchWatermarkRemoverTool').then((mod) => mod.BatchWatermarkRemoverTool), { ssr: false, loading: ToolLoading });
const SmartDataRedactorTool = dynamic(() => import('@/components/tools/smart-data-redactor/SmartDataRedactorTool').then((mod) => mod.SmartDataRedactorTool), { ssr: false, loading: ToolLoading });
const BookmarksAutoGeneratorTool = dynamic(() => import('@/components/tools/bookmarks-auto-generator/BookmarksAutoGeneratorTool').then((mod) => mod.BookmarksAutoGeneratorTool), { ssr: false, loading: ToolLoading });
const BatchBarcodeInjectorTool = dynamic(() => import('@/components/tools/batch-barcode-injector/BatchBarcodeInjectorTool').then((mod) => mod.BatchBarcodeInjectorTool), { ssr: false, loading: ToolLoading });
const SignatureInkOptimizerTool = dynamic(() => import('@/components/tools/signature-ink-optimizer/SignatureInkOptimizerTool').then((mod) => mod.SignatureInkOptimizerTool), { ssr: false, loading: ToolLoading });
const DeadLinkDebuggerTool = dynamic(() => import('@/components/tools/dead-link-debugger/DeadLinkDebuggerTool').then((mod) => mod.DeadLinkDebuggerTool), { ssr: false, loading: ToolLoading });
const InteractiveTocGeneratorTool = dynamic(() => import('@/components/tools/interactive-toc-generator/InteractiveTocGeneratorTool').then((mod) => mod.InteractiveTocGeneratorTool), { ssr: false, loading: ToolLoading });
const GlobalInvoiceParserTool = dynamic(() => import('@/components/tools/global-invoice-parser/GlobalInvoiceParserTool').then((mod) => mod.GlobalInvoiceParserTool), { ssr: false, loading: ToolLoading });
const PdfDeskewAlignerTool = dynamic(() => import('@/components/tools/pdf-deskew-aligner/PdfDeskewAlignerTool').then((mod) => mod.PdfDeskewAlignerTool), { ssr: false, loading: ToolLoading });
const PdfTwoColumnReflowerTool = dynamic(() => import('@/components/tools/pdf-two-column-reflower/PdfTwoColumnReflowerTool').then((mod) => mod.PdfTwoColumnReflowerTool), { ssr: false, loading: ToolLoading });
const PdfPageResizerUniformTool = dynamic(() => import('@/components/tools/pdf-page-resizer-uniform/PdfPageResizerUniformTool').then((mod) => mod.PdfPageResizerUniformTool), { ssr: false, loading: ToolLoading });
const HandwritingInkContrastBoosterTool = dynamic(() => import('@/components/tools/handwriting-ink-contrast-booster/HandwritingInkContrastBoosterTool').then((mod) => mod.HandwritingInkContrastBoosterTool), { ssr: false, loading: ToolLoading });
const PdfSpineBookbinderTool = dynamic(() => import('@/components/tools/pdf-spine-bookbinder/PdfSpineBookbinderTool').then((mod) => mod.PdfSpineBookbinderTool), { ssr: false, loading: ToolLoading });
const PdfSignatureAnchorHelperTool = dynamic(() => import('@/components/tools/pdf-signature-anchor-helper/PdfSignatureAnchorHelperTool').then((mod) => mod.PdfSignatureAnchorHelperTool), { ssr: false, loading: ToolLoading });
const PdfLosslessSlicerTool = dynamic(() => import('@/components/tools/pdf-lossless-slicer/PdfLosslessSlicerTool').then((mod) => mod.PdfLosslessSlicerTool), { ssr: false, loading: ToolLoading });
const PdfScratchpadCanvasTool = dynamic(() => import('@/components/tools/pdf-scratchpad-canvas/PdfScratchpadCanvasTool').then((mod) => mod.PdfScratchpadCanvasTool), { ssr: false, loading: ToolLoading });
const PhotoTilingPrepressTool = dynamic(() => import('@/components/tools/photo-tiling-prepress/PhotoTilingPrepressTool').then((mod) => mod.PhotoTilingPrepressTool), { ssr: false, loading: ToolLoading });

const PortableConversionTool = dynamic(() => import('@/components/tools/portable-conversion/PortableConversionTool').then((mod) => mod.PortableConversionTool), { ssr: false, loading: ToolLoading });

export function ToolWorkspace({ toolId }: { toolId: string }) {
  const t = useTranslations();
    switch (toolId) {
      case 'pdf-to-html':
        return <PortableConversionTool mode="pdf-to-html" />;
      case 'pdf-to-txt':
        return <PortableConversionTool mode="pdf-to-txt" />;
      case 'pdf-to-csv':
        return <PortableConversionTool mode="pdf-to-csv" />;
      case 'html-to-pdf':
        return <PortableConversionTool mode="html-to-pdf" />;
      case 'merge-pdf':
        return <MergePDFTool />;
      case 'split-pdf':
        return <SplitPDFTool />;
      case 'delete-pages':
        return <DeletePagesTool />;
      case 'rotate-pdf':
        return <RotatePDFTool />;
      case 'rotate-custom':
        return <RotateCustomTool />;
      case 'overlay-pdf':
        return <OverlayPDFTool />;
      case 'add-page-labels':
        return <AddPageLabelsTool />;
      case 'timestamp-pdf':
        return <TimestampPDFTool />;
      case 'add-blank-page':
        return <AddBlankPageTool />;
      case 'reverse-pages':
        return <ReversePagesTool />;
      case 'n-up-pdf':
        return <NUpPDFTool />;
      case 'grid-combine':
        return <GridCombineTool />;
      case 'alternate-merge':
        return <AlternateMergeTool />;
      case 'divide-pages':
        return <DividePagesTool />;
      case 'combine-single-page':
        return <CombineSinglePageTool />;
      case 'posterize-pdf':
        return <PosterizePDFTool />;
      case 'pdf-multi-tool':
        return <PDFMultiTool />;
      case 'add-attachments':
        return <AddAttachmentsTool />;
      case 'extract-attachments':
        return <ExtractAttachmentsTool />;
      case 'extract-images':
        return <ExtractImagesTool />;
      case 'edit-attachments':
        return <EditAttachmentsTool />;
      case 'view-metadata':
        return <ViewMetadataTool />;
      case 'edit-metadata':
        return <EditMetadataTool />;
      case 'pdf-to-zip':
        return <PDFsToZipTool />;
      case 'compare-pdfs':
        return <ComparePDFsTool />;
      case 'edit-pdf':
        return <EditPDFTool />;
      // Convert to PDF tools
      case 'image-to-pdf':
        return <ImageToPDFTool />;
      case 'jpg-to-pdf':
        return <ImageToPDFTool imageType="jpg" />;
      case 'png-to-pdf':
        return <ImageToPDFTool imageType="png" />;
      case 'webp-to-pdf':
        return <ImageToPDFTool imageType="webp" />;
      case 'bmp-to-pdf':
        return <ImageToPDFTool imageType="bmp" />;
      case 'tiff-to-pdf':
        return <ImageToPDFTool imageType="tiff" />;
      case 'svg-to-pdf':
        return <ImageToPDFTool imageType="svg" />;
      case 'heic-to-pdf':
        return <ImageToPDFTool imageType="heic" />;
      case 'psd-to-pdf':
        return <PSDToPDFTool />;
      case 'txt-to-pdf':
        return <TextToPDFTool />;
      case 'json-to-pdf':
        return <JSONToPDFTool />;
      // Optimize & Repair tools
      case 'compress-pdf':
        return <CompressPDFTool />;
      case 'sign-pdf':
        return <SignPDFTool />;
      case 'crop-pdf':
        return <CropPDFTool />;
      case 'fix-page-size':
        return <FixPageSizeTool />;
      case 'organize-pdf':
        return <OrganizePDFTool />;
      case 'extract-pages':
        return <ExtractPagesTool />;
      case 'bookmark':
        return <BookmarkTool />;
      case 'page-numbers':
        return <PageNumbersTool />;
      case 'add-watermark':
        return <WatermarkTool />;
      case 'header-footer':
        return <HeaderFooterTool />;
      case 'invert-colors':
        return <InvertColorsTool />;
      case 'background-color':
        return <BackgroundColorTool />;
      case 'text-color':
        return <TextColorTool />;
      case 'table-of-contents':
        return <TableOfContentsTool />;
      case 'add-stamps':
        return <StampsTool />;
      case 'remove-annotations':
        return <RemoveAnnotationsTool />;
      case 'form-filler':
        return <FormFillerTool />;
      case 'form-creator':
        return <FormCreatorTool />;
      case 'remove-blank-pages':
        return <RemoveBlankPagesTool />;
      case 'pdf-to-jpg':
        return <PDFToImageTool outputFormat="jpg" />;
      case 'pdf-to-png':
        return <PDFToImageTool outputFormat="png" />;
      case 'pdf-to-webp':
        return <PDFToImageTool outputFormat="webp" />;
      case 'pdf-to-bmp':
        return <PDFToImageTool outputFormat="bmp" />;
      case 'pdf-to-tiff':
        return <PDFToTIFFTool />;
      case 'pdf-to-svg':
        return <PDFToSVGTool />;
      case 'pdf-to-greyscale':
        return <PDFToGreyscaleTool />;
      case 'pdf-to-json':
        return <PDFToJSONTool />;
      case 'pdf-to-docx':
        return <PDFToDocxTool />;
      case 'pdf-to-pptx':
        return <PDFToPptxTool />;
      case 'pdf-to-excel':
        return <PDFToExcelTool />;
      case 'pdf-to-markdown':
        return <PDFToMarkdownTool />;
      case 'ocr-pdf':
        return <OCRPDFTool />;
      case 'linearize-pdf':
        return <LinearizePDFTool />;
      case 'page-dimensions':
        return <PageDimensionsTool />;
      case 'remove-restrictions':
        return <RemoveRestrictionsTool />;
      case 'repair-pdf':
        return <RepairPDFTool />;
      case 'encrypt-pdf':
        return <EncryptPDFTool />;
      case 'decrypt-pdf':
        return <DecryptPDFTool />;
      case 'sanitize-pdf':
        return <SanitizePDFTool />;
      case 'find-and-redact':
        return <FindAndRedactTool />;
      case 'redact-pdf':
        return <RedactPDFTool />;
      case 'flatten-pdf':
        return <FlattenPDFTool />;
      case 'remove-metadata':
        return <RemoveMetadataTool />;
      case 'change-permissions':
        return <ChangePermissionsTool />;
      // Office to PDF conversion tools
      case 'word-to-pdf':
        return <WordToPDFTool />;
      case 'excel-to-pdf':
        return <ExcelToPDFTool />;
      case 'pptx-to-pdf':
        return <PPTXToPDFTool />;
      case 'xps-to-pdf':
        return <XPSToPDFTool />;
      case 'rtf-to-pdf':
        return <RTFToPDFTool />;
      case 'epub-to-pdf':
        return <EPUBToPDFTool />;
      case 'mobi-to-pdf':
        return <MOBIToPDFTool />;
      case 'fb2-to-pdf':
        return <FB2ToPDFTool />;
      case 'djvu-to-pdf':
        return <DJVUToPDFTool />;
      // New tools
      case 'deskew-pdf':
        return <DeskewPDFTool />;
      case 'pdf-booklet':
        return <PDFBookletTool />;
      case 'rasterize-pdf':
        return <RasterizePDFTool />;
      case 'markdown-to-pdf':
        return <MarkdownToPDFTool />;
      case 'email-to-pdf':
        return <EmailToPDFTool />;
      case 'cbz-to-pdf':
        return <CBZToPDFTool />;
      case 'pdf-to-cbz':
        return <PDFToCBZTool />;
      case 'pdf-to-pdfa':
        return <PDFToPDFATool />;
      case 'font-to-outline':
        return <FontToOutlineTool />;
      case 'extract-tables':
        return <ExtractTablesTool />;
      case 'ocg-manager':
        return <OCGManagerTool />;
      case 'pdf-reader':
        return <PDFReaderTool />;
      case 'digital-sign-pdf':
        return <DigitalSignPDFTool />;
      case 'validate-signature':
        return <ValidateSignatureTool />;
      case 'ai-pdf-reflower':
        return <AIPDFReflowerTool />;
      case 'citation-linker':
        return <CitationLinkerTool />;
      case 'vector-extractor':
        return <PDFVectorExtractorTool />;
      case 'deep-sanitize':
        return <DeepSanitizeTool />;
      case 'booklet-folding-simulator':
        return <BookletFoldingSimulatorTool />;
      case 'pdf-to-slide':
        return <PDFToSlideTool />;
      case 'form-logic-designer':
        return <FormLogicDesignerTool />;
      case 'eink-optimizer':
        return <EinkOptimizerTool />;
      case 'cert-cryptor':
        return <CertCryptorTool />;
      case 'passport-id-composer':
        return <PassportIdComposerTool />;
      case 'annotation-exporter':
        return <AnnotationExporterTool />;
      case 'batch-watermark-remover':
        return <BatchWatermarkRemoverTool />;
      case 'smart-data-redactor':
        return <SmartDataRedactorTool />;
      case 'bookmarks-auto-generator':
        return <BookmarksAutoGeneratorTool />;
      case 'batch-barcode-injector':
        return <BatchBarcodeInjectorTool />;
      case 'signature-ink-optimizer':
        return <SignatureInkOptimizerTool />;
      case 'dead-link-debugger':
        return <DeadLinkDebuggerTool />;
      case 'interactive-toc-generator':
        return <InteractiveTocGeneratorTool />;
      case 'global-invoice-parser':
        return <GlobalInvoiceParserTool />;
      case 'pdf-deskew-aligner':
        return <PdfDeskewAlignerTool />;
      case 'pdf-two-column-reflower':
        return <PdfTwoColumnReflowerTool />;
      case 'pdf-page-resizer-uniform':
        return <PdfPageResizerUniformTool />;
      case 'handwriting-ink-contrast-booster':
        return <HandwritingInkContrastBoosterTool />;
      case 'pdf-spine-bookbinder':
        return <PdfSpineBookbinderTool />;
      case 'pdf-signature-anchor-helper':
        return <PdfSignatureAnchorHelperTool />;
      case 'pdf-lossless-slicer':
        return <PdfLosslessSlicerTool />;
      case 'pdf-scratchpad-canvas':
        return <PdfScratchpadCanvasTool />;
      case 'photo-tiling-prepress':
        return <PhotoTilingPrepressTool />;
      // Add more tool cases here as they are implemented
      default:
        return (
          <div className="p-8 text-center text-[hsl(var(--color-muted-foreground))]">
            <p>{t('tools.comingSoon')}</p>
          </div>
        );
    }
}
