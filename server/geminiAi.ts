import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface SmartSellContext {
  commodityName: string;
  category: 'Pertanian' | 'Perikanan';
  commodityType: string;
  quantityKg: number;
  harvestDate: string;
  storageDays: number;
  qualityStatus: string;
  warehouseName: string | null;
  avgStorageTempC: number | null;
  avgStorageHumidityPct: number | null;
  marketPricesDemo: Array<{ recorded_date: string; price_per_kg: number; region: string }>;
}

export interface SmartSellOutput {
  recommended_action: string;
  optimal_sell_window: string;
  price_trend: string;
  urgency_level: 'Prioritas Tinggi' | 'Prioritas Sedang' | 'Prioritas Rendah';
  rationale: string;
  action_advice: string;
}

export async function generateSmartSellRecommendation(ctx: SmartSellContext): Promise<SmartSellOutput> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi pada panel Secrets AI Studio.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const priceSummary =
    ctx.marketPricesDemo.length > 0
      ? ctx.marketPricesDemo.map((p) => `${p.recorded_date}: Rp ${p.price_per_kg.toLocaleString('id-ID')}/kg (${p.region})`).join('; ')
      : 'Belum ada histori harga spesifik, gunakan analisis kehati-hatian tanpa mengarang angka pasti.';

  const prompt = `Analisis komoditas pascapanen berikut untuk membantu petani/nelayan mengambil keputusan waktu penjualan terbaik (AI Smart Sell Recommendation).

Data Komoditas & Penyimpanan:
- Nama Komoditas: ${ctx.commodityName} (${ctx.category} - ${ctx.commodityType})
- Jumlah Stok: ${ctx.quantityKg} kg
- Tanggal Panen/Tangkapan: ${ctx.harvestDate}
- Lama Penyimpanan: ${ctx.storageDays} hari
- Status Kualitas Terakhir: ${ctx.qualityStatus}
- Lokasi Gudang: ${ctx.warehouseName ?? 'Belum masuk gudang pendingin'}
- Rata-rata Suhu Ruang Simpan: ${ctx.avgStorageTempC !== null ? `${ctx.avgStorageTempC}°C` : 'Tidak tersedia'}
- Rata-rata Kelembapan: ${ctx.avgStorageHumidityPct !== null ? `${ctx.avgStorageHumidityPct}%` : 'Tidak tersedia'}
- Data Harga Pasar (BERLABEL DEMO): ${priceSummary}

Aturan Wajib:
1. Seluruh keluaran harus dalam Bahasa Indonesia profesional yang mudah dipahami petani/nelayan.
2. Ingat bahwa data harga pasar adalah data DEMO—sebutkan secara jujur bila merujuk tren DEMO dan jangan mengklaim prediksi harga pasti atau kesegaran mutlak hanya dari suhu.
3. Pilih urgency_level tepat salah satu dari: "Prioritas Tinggi", "Prioritas Sedang", atau "Prioritas Rendah".
4. Jelaskan alasan (rationale) secara jelas menghubungkan stok, lama simpan, status kualitas, kondisi suhu, dan tren harga DEMO.
5. Berikan saran tindakan praktis (action_advice) yang berfungsi sebagai pendukung keputusan, bukan keputusan otomatis.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'Anda adalah analis agribisnis dan rantai dingin maritim PanenSilo yang memberikan rekomendasi waktu penjualan objektif berbasis data penyimpanan IoT, inspeksi kualitas, dan harga pasar DEMO.',
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommended_action: {
            type: Type.STRING,
            description: 'Judul rekomendasi singkat, misal: Tahan Penyimpanan 3 Hari atau Jual Bertahap Sekarang.',
          },
          optimal_sell_window: {
            type: Type.STRING,
            description: 'Rentang waktu penjualan yang disarankan, misal: 13-16 Desember 2026.',
          },
          price_trend: {
            type: Type.STRING,
            description: 'Ringkasan tren harga pasar berdasarkan data DEMO.',
          },
          urgency_level: {
            type: Type.STRING,
            description: 'Harus tepat salah satu dari: Prioritas Tinggi, Prioritas Sedang, Prioritas Rendah.',
          },
          rationale: {
            type: Type.STRING,
            description: 'Penjelasan mengapa rekomendasi diberikan dengan meninjau stok, kualitas, suhu, dan harga DEMO.',
          },
          action_advice: {
            type: Type.STRING,
            description: 'Saran langkah konkret bagi petani atau nelayan di gudang dan marketplace.',
          },
        },
        required: ['recommended_action', 'optimal_sell_window', 'price_trend', 'urgency_level', 'rationale', 'action_advice'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Model Gemini tidak mengembalikan respons JSON.');
  }

  const parsed = JSON.parse(rawText) as SmartSellOutput;
  const allowedUrgencies = ['Prioritas Tinggi', 'Prioritas Sedang', 'Prioritas Rendah'] as const;
  const urgency = allowedUrgencies.includes(parsed.urgency_level) ? parsed.urgency_level : 'Prioritas Sedang';

  return {
    recommended_action: parsed.recommended_action,
    optimal_sell_window: parsed.optimal_sell_window,
    price_trend: parsed.price_trend,
    urgency_level: urgency,
    rationale: parsed.rationale,
    action_advice: parsed.action_advice,
  };
}
