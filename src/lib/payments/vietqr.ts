import QRCode from 'qrcode';

function tlv(tag: string, value: string): string {
  const len = Buffer.byteLength(value, 'utf8').toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

/**
 * Computes CRC-16/CCITT-FALSE (polynomial 0x1021, initial 0xFFFF) required by EMVCo / VietQR.
 */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface VietQrInput {
  napasBin: string; // e.g. '970436' for Vietcombank
  accountNumber: string;
  amountVnd: number;
  transferReference: string;
  merchantCity?: string;
}

/**
 * Builds an EMVCo / Napas247 VietQR-compatible TLV payload string with valid CRC-16 checksum.
 */
export function buildVietQrPayload(input: VietQrInput): string {
  const beneficiary = tlv('00', input.napasBin.trim()) + tlv('01', input.accountNumber.trim());
  const merchantAccountInfo =
    tlv('00', 'A000000727') +
    tlv('01', beneficiary) +
    tlv('02', 'QRIBFTTA');

  const sanitizedRef = input.transferReference.replace(/[^A-Za-z0-9]/g, '').slice(0, 25);
  const additionalData = tlv('08', sanitizedRef);

  const amountStr = Math.max(0, Math.round(input.amountVnd)).toString();

  const rawWithoutCrc =
    tlv('00', '01') +
    tlv('01', '12') + // dynamic QR with amount
    tlv('38', merchantAccountInfo) +
    tlv('53', '704') + // VND ISO 4217 numeric code
    tlv('54', amountStr) +
    tlv('58', 'VN') +
    tlv('62', additionalData) +
    '6304';

  const crc = computeCrc16Ccitt(rawWithoutCrc);
  return `${rawWithoutCrc}${crc}`;
}

export async function generateVietQrArtifact(input: VietQrInput): Promise<{
  payload: string;
  dataUrl: string;
}> {
  const payload = buildVietQrPayload(input);
  const dataUrl = await QRCode.toDataURL(payload, {
    width: 300,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
  return { payload, dataUrl };
}
