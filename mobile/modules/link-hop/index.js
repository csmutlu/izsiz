// Kısa linkin nereye gittiğini soran küçük yerel modül (yalnızca Android)
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule('IzsizLinkHop');
// İnternet izni olmayan derlemede false döner, ayar da gösterilmez
export const canExpand = !!native?.available;
export const hop = (url) => native.hop(url);
