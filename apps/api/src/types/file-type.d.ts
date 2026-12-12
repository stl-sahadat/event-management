declare module "file-type" {
  export interface FileTypeResult {
    ext: string;
    mime: string;
  }
  export function fileTypeFromBuffer(
    buffer: Uint8Array | Buffer,
  ): Promise<FileTypeResult | undefined>;
}
