import { siFacebook, siInstagram, siWhatsapp } from 'simple-icons';

const icons = new Map([
  ['Instagram', siInstagram],
  ['Facebook', siFacebook],
  ['WhatsApp', siWhatsapp],
]);
const images = new Map();

export function socialLogo(label) {
  const icon = icons.get(label);
  if (!icon) return '';
  if (images.has(label)) return images.get(label);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const context = canvas.getContext('2d');
  if (!context || typeof Path2D === 'undefined') return '';
  context.scale(4, 4);
  context.fillStyle = `#${icon.hex}`;
  context.fill(new Path2D(icon.path));
  const image = canvas.toDataURL('image/png');
  images.set(label, image);
  return image;
}
