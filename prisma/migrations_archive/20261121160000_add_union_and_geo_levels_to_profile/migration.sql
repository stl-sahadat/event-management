-- AlterTable
ALTER TABLE "Profile" ADD COLUMN "divisionId" TEXT;
ALTER TABLE "Profile" ADD COLUMN "upazilaId" TEXT;
ALTER TABLE "Profile" ADD COLUMN "unionId" TEXT;

-- CreateIndex
CREATE INDEX "Profile_divisionId_idx" ON "Profile"("divisionId");
CREATE INDEX "Profile_upazilaId_idx" ON "Profile"("upazilaId");
CREATE INDEX "Profile_unionId_idx" ON "Profile"("unionId");
CREATE INDEX IF NOT EXISTS "GeoUnit_type_idx" ON "GeoUnit"("type");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_upazilaId_fkey" FOREIGN KEY ("upazilaId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_unionId_fkey" FOREIGN KEY ("unionId") REFERENCES "GeoUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
