import { describe, expect, it } from "vitest";
import {
  DEFAULT_OTHER_INCOME_RUBRICS,
  RubricListError,
  normalizeRubricList,
  parseRubricList,
} from "@/lib/domain/rubric-lists";
import { getRubricLists, updateRubricLists } from "@/lib/domain/settings";

describe("Listes de rubriques", () => {
  it("nettoie une liste : espaces, vides et doublons sans tenir compte de la casse", () => {
    expect(normalizeRubricList(["  Location  des locaux ", "location des locaux", ""])).toEqual([
      "Location des locaux",
    ]);
  });

  it("refuse une rubrique trop longue ou une liste qui n'est pas une liste de textes", () => {
    expect(() => normalizeRubricList(["x".repeat(61)])).toThrow(RubricListError);
    expect(() => normalizeRubricList("Location")).toThrow(RubricListError);
    expect(() => normalizeRubricList(Array.from({ length: 31 }, (_, i) => `R${i}`))).toThrow(RubricListError);
  });

  it("revient à la liste par défaut quand le réglage est illisible", () => {
    expect(parseRubricList("pas du json", DEFAULT_OTHER_INCOME_RUBRICS)).toEqual(DEFAULT_OTHER_INCOME_RUBRICS);
    expect(parseRubricList(null, [])).toEqual([]);
    expect(parseRubricList('["Dons"]', DEFAULT_OTHER_INCOME_RUBRICS)).toEqual(["Dons"]);
  });

  it("donne les listes par défaut puis enregistre une liste modifiée", async () => {
    await updateRubricLists({ customAnnexRubrics: [], otherIncomeRubrics: DEFAULT_OTHER_INCOME_RUBRICS });
    expect(await getRubricLists()).toEqual({
      otherIncomeRubrics: DEFAULT_OTHER_INCOME_RUBRICS,
      customAnnexRubrics: [],
    });
    expect(DEFAULT_OTHER_INCOME_RUBRICS).toEqual([
      "Location des locaux",
      "Dons et subventions",
      "Ventes diverses",
      "Autres recettes",
    ]);
    await updateRubricLists({ customAnnexRubrics: [" Fournitures "] });
    expect((await getRubricLists()).customAnnexRubrics).toEqual(["Fournitures"]);
    await updateRubricLists({ customAnnexRubrics: [] });
  });

  it("n'enregistre rien si l'une des deux listes est refusée", async () => {
    await expect(
      updateRubricLists({ otherIncomeRubrics: ["Seulement ceci"], customAnnexRubrics: ["x".repeat(61)] })
    ).rejects.toThrow(RubricListError);
    expect((await getRubricLists()).otherIncomeRubrics).toEqual(DEFAULT_OTHER_INCOME_RUBRICS);
  });
});
