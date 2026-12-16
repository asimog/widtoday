"use client";

import { createLibrary } from "@openuidev/react-lang";
import { Module, Page } from "./page/components";

export const library = createLibrary({ id: "widtoday-page", root: "Page", components: [Page, Module] });
