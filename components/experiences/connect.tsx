"use client";

import { useCallback, type ReactNode } from "react";
import type { Tools } from "@/components/ProgramView";
import { LookUpFact, LookUpMolecule, type CardFacts, type MoleculeFacts } from "./discover";
import { KeepDrawing } from "./make";

/** Real molecules, through the same tool and the same checks as any other screen. */
export function ConnectDiscover({ tools, children }: { tools: Tools; children: ReactNode }) {
  const lookUp = useCallback(async (name: string) => {
    if (!tools.molecule) throw new Error("Not connected");
    return (await tools.molecule({ name })) as MoleculeFacts;
  }, [tools]);
  const lookUpFact = useCallback(async (kind: string, name: string) => {
    if (!tools.trusted_fact) throw new Error("Not connected");
    return (await tools.trusted_fact({ kind, name })) as CardFacts;
  }, [tools]);
  return (
    <LookUpMolecule value={lookUp}>
      <LookUpFact value={lookUpFact}>{children}</LookUpFact>
    </LookUpMolecule>
  );
}

export function ConnectMake({ tools, children }: { tools: Tools; children: ReactNode }) {
  const keep = useCallback(async (png: Blob) => void (await tools.keep_drawing!({ png })), [tools]);
  return <KeepDrawing value={tools.keep_drawing ? keep : null}>{children}</KeepDrawing>;
}
