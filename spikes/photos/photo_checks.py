from PIL import Image, ExifTags
import imagehash

def get_exif_data(image_path):
    image = Image.open(image_path)
    exif_data = {}
    if hasattr(image, '_getexif'):
        info = image._getexif()
        if info:
            for tag, value in info.items():
                decoded = ExifTags.TAGS.get(tag, tag)
                exif_data[decoded] = value
    return exif_data

def get_hash(image_path):
    image = Image.open(image_path)
    return imagehash.dhash(image)

def compress_image(image_path, output_path, quality=85):
    image = Image.open(image_path)
    image.save(output_path, "JPEG", optimize=True, quality=quality)
    print(f"Compressed image saved to {output_path}")

if __name__ == "__main__":
    # Example usage (would require an actual image file)
    print("This script requires an image file to function.")
    # exif = get_exif_data("example.jpg")
    # phash = get_hash("example.jpg")
    # compress_image("example.jpg", "compressed.jpg")
