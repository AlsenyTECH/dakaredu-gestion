import { describe, expect, it } from "vitest";
import { initials } from "@/components/ui/profile-menu";

describe("Initiales du bouton profil", () => {
  it("prend la première lettre du prénom et du nom, sans la civilité", () => {
    expect(initials("M. Lom")).toBe("LO");
    expect(initials("Mamadou Lamine Diallo")).toBe("MD");
    expect(initials("  awa  ")).toBe("AW");
    expect(initials("")).toBe("?");
  });
});
