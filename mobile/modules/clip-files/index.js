// Panodaki dosyaları okuyan ve temizlerini panoya koyan küçük yerel modül (yalnızca Android)
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule('IzsizClipFiles');
export const clipFiles = async () => (native ? native.read() : []);
// Panodaki şeyi bu uygulama mı koydu (yani zaten temiz mi)
export const clipIsOurs = async () => !!native && native.isOurs();
export const putFiles = async (uris, types) => !!native && native.write(uris, types);
