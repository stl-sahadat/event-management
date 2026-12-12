export function isDistrictCircularsEnabled(): boolean {
  return (
    process.env.ENABLE_DISTRICT_CIRCULARS === "true" ||
    process.env.NEXT_PUBLIC_ENABLE_DISTRICT_CIRCULARS === "true"
  );
}
