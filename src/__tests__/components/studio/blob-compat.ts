/** jsdom does not expose the standard Blob convenience methods used by WebView. */
Object.defineProperties(Blob.prototype, {
  arrayBuffer: {
    configurable: true,
    value: function arrayBuffer(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = reject;
        reader.readAsArrayBuffer(this);
      });
    },
  },
  text: {
    configurable: true,
    value: function text(this: Blob) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsText(this);
      });
    },
  },
});
