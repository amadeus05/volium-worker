export type MediaFile = {
  id: string;
  ownerType: string;
  ownerId: string;
  collection: string;
  position: number;
  r2Key: string;
  contentType: string;
  publicUrl: string;
  createdAt: number;
  meta: Record<string, unknown>;
};

export type ImportMedia = {
  ownerType: string;
  ownerId: string;
  collection: string;
  position: number;
  url: string;
  meta?: Record<string, unknown>;
};

export interface MediaStore {
  importFromUrl(input: ImportMedia): Promise<MediaFile>;
  getById(id: string): Promise<{ file: MediaFile; body: Uint8Array } | null>;
}
