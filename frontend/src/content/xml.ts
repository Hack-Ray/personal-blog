/** Text for an XML element or attribute. XML 1.0 has no way to write the control characters and noncharacters
 * left out here, and one of them would make the whole document invalid. */
export const escapeXml = (s: string): string =>
  s
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
