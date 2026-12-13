/** Undecodable bytes surface as U+FFFD, so reject them. Also strips the BOM. */
export function cleanUtf8(text: string): string {
  if (text.includes('�')) throw new Error('File is not valid UTF-8 text.');
  return text.replace(/^﻿/, '');
}
