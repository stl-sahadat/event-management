import { Type } from "class-transformer";
import { IsArray, IsOptional, IsString, ValidateNested } from "class-validator";

export class GalleryPhotoItemDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  title?: string;
}

export class CreateAlbumDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  eventId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GalleryPhotoItemDto)
  photos?: GalleryPhotoItemDto[];
}

export class UpdateAlbumDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  eventId?: string | null;
}

export class AddPhotosDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GalleryPhotoItemDto)
  photos!: GalleryPhotoItemDto[];
}
