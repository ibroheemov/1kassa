// In-store EAN-13: the "20" prefix is reserved for store-internal codes, so it can't clash with a real
// manufacturer barcode. 10 random digits, then the standard check digit. Uses the Web Crypto global, so this
// runs unmodified in the browser (product form) and on the server (POST /api/products).
export function generateBarcode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const body = "20" + Array.from(bytes, (b) => b % 10).join("");
  const sum = body.split("").reduce((acc, d, i) => acc + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return body + ((10 - (sum % 10)) % 10);
}
