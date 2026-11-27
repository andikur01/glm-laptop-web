import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()

const products = [
  { code: 'GLM-001', name: 'ASUS ROG Strix G16 (2024)', brand: 'ASUS', category: 'gaming', cpu: 'Intel Core i9-14900HX', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4070 8GB', screen: '16" QHD+ 240Hz', os: 'Windows 11 Home', desc: 'Flagship gaming ROG dengan pendinginan ROG Intelligent Cooling, layar 240Hz untuk competitive gaming, dan chassis premium dengan pencahayaan per-key RGB.', price: 28499000, oldPrice: 31999000, stock: 7, image: '/laptops/rog.jpg', featured: true },
  { code: 'GLM-002', name: 'MacBook Pro 14 M3 Pro', brand: 'Apple', category: 'desain', cpu: 'Apple M3 Pro 11-core', ram: '18GB Unified', storage: 'SSD 512GB', gpu: 'GPU 14-core', screen: '14.2" Liquid Retina XDR', os: 'macOS Sonoma', desc: 'Laptop profesional untuk kreator: chip M3 Pro, layar XDR 1600 nit peak, hingga 18 jam baterai, dan build aluminum satu bagian terbaik di kelasnya.', price: 29999000, oldPrice: null, stock: 4, image: '/laptops/macbook-pro.jpg', featured: true },
  { code: 'GLM-003', name: 'MacBook Air M3 13', brand: 'Apple', category: 'ultrabook', cpu: 'Apple M3 8-core', ram: '16GB Unified', storage: 'SSD 512GB', gpu: 'GPU 10-core', screen: '13.6" Liquid Retina', os: 'macOS Sonoma', desc: 'Tipis, senyap, tanpa kipas, tetap kuat untuk editing. Baterai sampai 18 jam dan bobot hanya 1,24 kg.', price: 18499000, oldPrice: 19999000, stock: 3, image: '/laptops/macbook-air.jpg', featured: false },
  { code: 'GLM-004', name: 'Lenovo Legion 5 (2024)', brand: 'Lenovo', category: 'gaming', cpu: 'AMD Ryzen 7 8845HS', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4060 8GB', screen: '15.6" WQHD 165Hz', os: 'Windows 11 Home', desc: 'Gaming laptop paling worth it di kelasnya: chassis Lenovo Legion ColdFront, keyboard legendaris, dan layar 165Hz G-SYNC ready.', price: 19999000, oldPrice: 21999000, stock: 6, image: '/laptops/legion.jpg', featured: true },
  { code: 'GLM-005', name: 'Acer Predator Helios Neo 16', brand: 'Acer', category: 'gaming', cpu: 'Intel Core i7-14650HX', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4060 8GB', screen: '16" WQXGA 165Hz', os: 'Windows 11 Home', desc: 'Predator dengan harga masuk akal: performa HX series, dual-fan AeroBlade 3D, dan layar 16:10 yang tajam untuk gaming dan kerja.', price: 18799000, oldPrice: null, stock: 9, image: '/laptops/predator.jpg', featured: false },
  { code: 'GLM-006', name: 'HP Omen 16', brand: 'HP', category: 'gaming', cpu: 'Intel Core i7-14700HX', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4070 8GB', screen: '16.1" QHD 165Hz', os: 'Windows 11 Home', desc: 'RTX 4070 di harga agresif, bodi metallic solid, plus OMEN Gaming Hub untuk tuning voltase dan fan curve.', price: 21999000, oldPrice: 23999000, stock: 2, image: '/laptops/omen.jpg', featured: false },
  { code: 'GLM-007', name: 'MSI Katana 15 B13V', brand: 'MSI', category: 'gaming', cpu: 'Intel Core i7-13620H', ram: '16GB DDR5', storage: 'SSD 512GB NVMe', gpu: 'NVIDIA RTX 4050 6GB', screen: '15.6" FHD 144Hz', os: 'Windows 11 Home', desc: 'Pintu masuk ke dunia gaming MSI: Cooler Boost 5, layar 144Hz, dan desain Katana yang ikonik.', price: 15499000, oldPrice: null, stock: 8, image: '/laptops/msi.jpg', featured: false },
  { code: 'GLM-008', name: 'Dell XPS 15 9530', brand: 'Dell', category: 'desain', cpu: 'Intel Core i7-13700H', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4050 6GB', screen: '15.6" OLED 3.5K', os: 'Windows 11 Pro', desc: 'Premium productivity: layar OLED 3.5K sentuh, bodi CNC aluminum, speaker quadrilateral, cocok untuk desainer dan video editor.', price: 27999000, oldPrice: null, stock: 3, image: '/laptops/xps.jpg', featured: false },
  { code: 'GLM-009', name: 'Razer Blade 15', brand: 'Razer', category: 'gaming', cpu: 'Intel Core i7-13800H', ram: '16GB DDR5', storage: 'SSD 1TB NVMe', gpu: 'NVIDIA RTX 4060 8GB', screen: '15.6" QHD 240Hz', os: 'Windows 11 Home', desc: 'Gaming laptop dengan desain paling ikonik: chassis hitam CNC aluminum, Chroma RGB, dan performa kelas workstation.', price: 32999000, oldPrice: null, stock: 2, image: '/laptops/razer.jpg', featured: false },
  { code: 'GLM-010', name: 'ASUS Zenbook 14 OLED', brand: 'ASUS', category: 'ultrabook', cpu: 'Intel Core Ultra 7 155H', ram: '16GB LPDDR5X', storage: 'SSD 1TB NVMe', gpu: 'Intel Arc Graphics', screen: '14" 3K OLED 120Hz', os: 'Windows 11 Home', desc: 'Ultrabook NPU-ready dengan layar OLED 3K 120Hz, baterai 75Wh, dan sertifikasi MIL-STD. Ideal untuk kerja mobile.', price: 16999000, oldPrice: 17999000, stock: 10, image: '/laptops/zenbook.jpg', featured: false },
  { code: 'GLM-011', name: 'Acer Swift Go 14', brand: 'Acer', category: 'ultrabook', cpu: 'Intel Core Ultra 5 125H', ram: '16GB LPDDR5X', storage: 'SSD 512GB NVMe', gpu: 'Intel Arc Graphics', screen: '14" OLED 90Hz', os: 'Windows 11 Home', desc: 'OLED terbaik di kelas menengah: ringan 1,3 kg, webcam FHD+ dengan shutter, dan Intel Core Ultra dengan NPU AI.', price: 12499000, oldPrice: null, stock: 12, image: '/laptops/swift.jpg', featured: false },
  { code: 'GLM-012', name: 'Lenovo ThinkPad X1 Carbon Gen 12', brand: 'Lenovo', category: 'kantor', cpu: 'Intel Core Ultra 7 155H', ram: '32GB LPDDR5X', storage: 'SSD 1TB NVMe', gpu: 'Intel Arc Graphics', screen: '14" WUXGA Anti-glare', os: 'Windows 11 Pro', desc: 'Business laptop terbaik: carbon fiber 986 gram, keyboard terbaik di industri, dan keamanan enterprise ThinkShield.', price: 26999000, oldPrice: null, stock: 5, image: '/laptops/thinkpad.jpg', featured: false },
]

async function main() {
  const count = await db.product.count()
  if (count > 0) {
    console.log('Seed dilewati: produk sudah ada,', count, 'item')
  } else {
    for (const p of products) {
      await db.product.create({ data: p })
    }
    console.log('Seed selesai:', products.length, 'produk')
  }
}

main().finally(() => db.$disconnect())
