/*
  Warnings:

  - You are about to drop the column `deletedById` on the `AuditLog` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_deletedById_fkey";

-- AlterTable
ALTER TABLE "AuditLog" DROP COLUMN "deletedById";
