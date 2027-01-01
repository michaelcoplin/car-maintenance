// Getting an invoice file ready to send. The API takes base64 in the request body and caps a file at
// 4 MB, so large phone photos are shrunk first. PDFs cannot be shrunk and are refused when too big.

export const MAX_BYTES = 4_000_000
export const MAX_FILES = 5
const MAX_SIDE = 2400
const SHRINK_ABOVE = 1_500_000

export function fitSize(width: number, height: number, maxSide = MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxSide) return { width, height }
  const scale = maxSide / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot resize photos.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= MAX_BYTES - 200_000) return blob
  }
  throw new Error('That photo is too large even after shrinking it.')
}

export async function prepareInvoice(file: File): Promise<{ filename: string; data: string }> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (isPdf) {
    if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 4 MB. Try a smaller PDF or a photo of it.`)
    return { filename: file.name, data: toBase64(new Uint8Array(await file.arrayBuffer())) }
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error(`${file.name} is not a PDF, PNG, JPEG or WebP file.`)
  }
  const blob = file.size > SHRINK_ABOVE ? await shrink(file) : file
  const name = blob === file ? file.name : file.name.replace(/\.[^.]*$/, '') + '.jpg'
  return { filename: name, data: toBase64(new Uint8Array(await blob.arrayBuffer())) }
}
