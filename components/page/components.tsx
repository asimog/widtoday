"use client";

import { createContext, useContext, type ReactNode } from "react";
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";

/** The app decides how to show a module by its id. Each one is its own program. */
export const ShowModule = createContext<(id: string, size: string) => ReactNode>(() => null);

/** Off where the app already shows the title, such as over the picture on a home. */
export const ShowTitle = createContext(true);

export const Module = defineComponent({
  name: "Module",
  description: "One saved module, by its id.",
  props: z.object({ module: z.string(), size: z.enum(["small", "wide"]).optional() }),
  component: function ModuleView({ props }) {
    return useContext(ShowModule)(props.module, props.size ?? "wide");
  },
});

export const Page = defineComponent({
  name: "Page",
  description: "A person's page. It only arranges modules.",
  props: z.object({ title: z.string(), modules: z.array(Module.ref) }),
  component: function PageView({ props, renderNode }) {
    const titled = useContext(ShowTitle);
    return (
      <div className="wt-page">
        {titled && <h1>{props.title}</h1>}
        <div className="wt-modules">
          {[props.modules].flat().map((module, index) => {
            const { props: given } = (module ?? {}) as { props?: { module?: string; size?: string } };
            // Keyed by the module itself, so moving or adding one never rebuilds the others.
            return (
              <div key={given?.module ?? index} data-size={given?.size ?? "wide"}>
                {renderNode(module)}
              </div>
            );
          })}
        </div>
      </div>
    );
  },
});
