import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getSettings, setNextReceiptSequence, updateSettings } from "@/lib/domain/settings";
import { nextOfficialReceiptNumber } from "@/lib/domain/accounting";

describe("Paramètres", () => {
  it("donne les noms des modèles par défaut", async () => {
    const s = await getSettings();
    expect(s.bilanResponsableWord).toBe("M. ABDOU DIAKHATE");
    expect(s.bilanCaissiereWord).toBe("MME DIALLO");
    expect(s.bilanResponsableExcel).toBe("MR. DIAKHATE");
    expect(s.bilanCaissierExcel).toBe("Mr.LOM");
  });

  it("masque la rubrique Situation par défaut et l'affiche sur demande", async () => {
    expect((await getSettings()).sidebarShowSituation).toBe("non");
    await updateSettings({ sidebarShowSituation: "oui" });
    expect((await getSettings()).sidebarShowSituation).toBe("oui");
    await updateSettings({ sidebarShowSituation: "non" });
  });

  it("enregistre un nom modifié", async () => {
    await updateSettings({ bilanCaissiereWord: "MME DIALLO FATOU" });
    expect((await getSettings()).bilanCaissiereWord).toBe("MME DIALLO FATOU");
    await updateSettings({ bilanCaissiereWord: "MME DIALLO" });
  });

  it("fixe le prochain numéro de reçu du mois sans jamais revenir en arrière", async () => {
    const year = 2100 + Math.floor(Math.random() * 800); // base de test réutilisée : un mois neuf à chaque passage
    const date = new Date(`${year}-03-10T12:00:00Z`);
    await prisma.$transaction((tx) => setNextReceiptSequence(tx, date, 58));
    expect(await prisma.$transaction((tx) => nextOfficialReceiptNumber(tx, date))).toBe(`${year}030058`);
    await expect(prisma.$transaction((tx) => setNextReceiptSequence(tx, date, 40))).rejects.toThrow(
      "déjà été attribué"
    );
  });
});
