import { appUrl } from './paths';

export interface ShareCardResult {
  blob: Blob;
  dataUrl: string;
  filename: string;
  siteUrl: string;
}

const PRODUCTION_URL = 'https://g.snapre.fun/';
// QR version 2, error correction M, byte encoding of PRODUCTION_URL.
// One row per number, most significant module first. Omit the code on other
// hosts so it can never take the recipient somewhere different from the text.
const PRODUCTION_QR = [
  0x1fd0c7f, 0x1055041, 0x175285d, 0x174cb5d, 0x175f05d,
  0x1043441, 0x1fd557f, 0x0000900, 0x13f9797, 0x05a5e1e,
  0x0f6fa29, 0x08083af, 0x1bdb661, 0x1698792, 0x1dff75f,
  0x16a61ad, 0x14407f6, 0x0017b16, 0x1fd2151, 0x1055713,
  0x1759ff3, 0x175c7c3, 0x174969f, 0x1040437, 0x1fd8d89,
];

export async function createShareCard(source: HTMLCanvasElement): Promise<ShareCardResult> {
  if (!source.width || !source.height) throw new Error('Game frame unavailable');
  const scale = Math.min(1440 / source.width, 1800 / source.height);
  const width = Math.round(source.width * scale);
  const frameHeight = Math.round(source.height * scale);
  const unit = Math.max(1, Math.round(width / 225));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = frameHeight + 38 * unit;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Copy the entire WebGL drawing buffer before yielding to the browser.
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, frameHeight);

  const siteUrl = shareSiteUrl();
  const qr = siteUrl === PRODUCTION_URL;
  const maxTextWidth = width - (qr ? 44 : 12) * unit;
  await document.fonts?.ready;
  ctx.translate(0, frameHeight);
  ctx.scale(unit, unit);
  ctx.fillStyle = '#efe9db';
  ctx.fillRect(0, 0, width / unit, 38);
  ctx.fillStyle = '#322537';
  ctx.font = 'bold 15px comic, "Arial Rounded MT Bold", sans-serif';
  ctx.fillText('Bobby Carrot', 6, 19, maxTextWidth / unit);
  ctx.fillStyle = '#963755';
  ctx.font = 'bold 7px comic, sans-serif';
  ctx.fillText(siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''), 6.5, 31, maxTextWidth / unit);

  if (qr) {
    ctx.fillStyle = '#322537';
    const start = width / unit - PRODUCTION_QR.length - 6;
    PRODUCTION_QR.forEach((bits, y) => {
      for (let x = 0; x < PRODUCTION_QR.length; x++) {
        if ((bits >>> (24 - x)) & 1) ctx.fillRect(start + x, 6 + y, 1, 1);
      }
    });
  }

  // Encode just once. The same PNG powers long-press preview, save and share.
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(image => {
      if (image) resolve(image);
      else reject(new Error('Share card export failed'));
    }, 'image/png');
  });
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const variant = width < frameHeight ? 'mobile' : 'desktop';
  return { blob, dataUrl, filename: `bobby-carrot-share-${variant}.png`, siteUrl };
}

function shareSiteUrl(): string {
  const { hostname } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '') return PRODUCTION_URL;
  return new URL(appUrl(''), window.location.href).href;
}
