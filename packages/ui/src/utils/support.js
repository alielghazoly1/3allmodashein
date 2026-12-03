/**
 * What the message box produced ({ text, images, voice }) → the request body.
 * Plain JSON when there are no files; otherwise a multipart form (photos + voice note + waveform).
 *   toMessageBody(payload, { topic, orderId })  — extra fields for a new conversation
 */
export function toMessageBody({ text = '', images = [], voice = null }, fields = {}) {
  if (!images.length && !voice) return { ...fields, message: text };

  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null && value !== '') form.append(key, value);
  }
  if (text) form.append('message', text);
  for (const image of images) form.append('images', image);
  if (voice) {
    form.append('voice', voice.blob, voice.fileName);
    if (voice.waveform?.length) form.append('waveform', JSON.stringify(voice.waveform));
  }
  return form;
}
