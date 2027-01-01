"use client";

import { registerStore } from "../kv";

export interface Idea {
  id: string;
  text: string;
  project: string;
  createdAt: string;
}

export interface IdeasState {
  ideas: Idea[];
}

export const ideasStore = registerStore<IdeasState>("planner_ideas_v1", { ideas: [] });
