export interface PreparedImageUpload {
  previewUrl: string;
  base64: string;
  mimeType: string;
}

export async function prepareImageForUpload(
  file: File,
): Promise<PreparedImageUpload> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("A kép betöltése nem sikerült."));
      el.src = objectUrl;
    });

    const maxWidth = 800;
    const maxHeight = 1200;
    const widthScale = img.width > maxWidth ? maxWidth / img.width : 1;
    const scaledHeight = img.height * widthScale;
    const heightScale =
      scaledHeight > maxHeight ? maxHeight / Math.max(img.height, 1) : widthScale;
    const scale = Math.min(1, widthScale, heightScale);
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas nem érhető el.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    const commaIdx = dataUrl.indexOf(",");
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    if (!base64) {
      throw new Error("Üres képadat.");
    }
    return {
      previewUrl: dataUrl,
      base64,
      mimeType: "image/jpeg",
    };
  } catch {
    if (file.size > 3_500_000) {
      throw new Error(
        "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve(reader.result);
        } else {
          reject(new Error("A fájl beolvasása sikertelen."));
        }
      };
      reader.onerror = () => reject(new Error("A fájl beolvasása sikertelen."));
      reader.readAsDataURL(file);
    });
    const commaIdx = dataUrl.indexOf(",");
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const mimeType = file.type || "image/jpeg";
    return {
      previewUrl: dataUrl,
      base64,
      mimeType,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
