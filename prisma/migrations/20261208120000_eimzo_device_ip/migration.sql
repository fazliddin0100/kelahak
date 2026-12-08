-- E-IMZO kompyuteri: oxirgi IP (ma'lumot uchun) va MAC mos kelmagan urinishdagi MAC lar
ALTER TABLE "user_eimzo_devices" ADD COLUMN "lastIp" TEXT NOT NULL DEFAULT '';
ALTER TABLE "user_eimzo_devices" ADD COLUMN "rejectedMacs" TEXT NOT NULL DEFAULT '';
