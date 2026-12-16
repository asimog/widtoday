import { z } from "zod/v4";
import { LookupFailed } from "@/server/platform/search";
import type { FactSource } from "./index";

const API = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound";
const ELEMENTS =
  "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi".split(" ");

const properties = z.object({
  PropertyTable: z.object({
    Properties: z
      .array(z.object({ CID: z.number(), MolecularFormula: z.string(), MolecularWeight: z.coerce.number(), IUPACName: z.string().optional(), CovalentUnitCount: z.number() }))
      .min(1),
  }),
});
const record = z.object({
  PC_Compounds: z
    .array(
      z.object({
        atoms: z.object({ aid: z.array(z.number()), element: z.array(z.number()) }),
        bonds: z.object({ aid1: z.array(z.number()), aid2: z.array(z.number()), order: z.array(z.number()) }).optional(),
        coords: z.array(
          z.object({ conformers: z.array(z.object({ x: z.array(z.number()), y: z.array(z.number()), z: z.array(z.number()).optional() })) }),
        ),
      }),
    )
    .min(1),
});

async function get<T>(path: string, shape: z.ZodType<T>): Promise<T | null> {
  let response: Response;
  try {
    response = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new LookupFailed("PubChem", undefined);
  }
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new LookupFailed("PubChem", response.status, Object.fromEntries(response.headers));
  return shape.parse(await response.json());
}

/**
 * Real molecules from PubChem: formula, weight, and where each atom is. A salt such as table salt
 * isn't one molecule, so it says so instead of drawing something that doesn't exist.
 */
export const molecules: FactSource = {
  kind: "molecule",
  source: "PubChem",
  fetch: async (name) => {
    const found = await get(`name/${encodeURIComponent(name)}/property/MolecularFormula,MolecularWeight,IUPACName,CovalentUnitCount/JSON`, properties);
    const about = found?.PropertyTable.Properties[0];
    if (!about) return null;
    const shape =
      (await get(`cid/${about.CID}/record/JSON?record_type=3d`, record)) ?? (await get(`cid/${about.CID}/record/JSON?record_type=2d`, record));
    const compound = shape?.PC_Compounds[0];
    const conformer = compound?.coords[0]?.conformers[0];
    if (!compound || !conformer) return null;

    const place = new Map(compound.atoms.aid.map((id, index) => [id, index]));
    const atoms = compound.atoms.element.map((number, index) => ({
      element: ELEMENTS[number - 1] ?? "?",
      x: conformer.x[index] ?? 0,
      y: conformer.y[index] ?? 0,
      z: conformer.z?.[index] ?? 0,
    }));
    const bonds = (compound.bonds?.aid1 ?? []).map((from, index) => ({
      from: place.get(from)!,
      to: place.get(compound.bonds!.aid2[index]!)!,
      order: compound.bonds!.order[index]!,
    }));
    return {
      page: `https://pubchem.ncbi.nlm.nih.gov/compound/${about.CID}`,
      value: {
        name,
        formula: about.MolecularFormula,
        weight: about.MolecularWeight,
        proper_name: about.IUPACName ?? null,
        atoms,
        bonds,
        // PubChem's own count of separate pieces. Salt has two, held together but never one molecule.
        one_molecule: about.CovalentUnitCount === 1,
      },
    };
  },
};
