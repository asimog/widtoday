/** Something made in WidToday that a message or a post points to. `gone` when the person may not see it. */
export type About = { id: string | null; kind: string; title: string };

export type ChatFace = { person: string | null; group: string | null; name: string; role: string | null; isNew: boolean };

export type ChatMessage = {
  id: string;
  by: string;
  mine: boolean;
  fromWidToday: boolean;
  text: string;
  about: About | null;
  at: string;
};

export type FeedPost = {
  id: string;
  by: string;
  mine: boolean;
  text: string;
  about: About | null;
  at: string;
  reactions: { emoji: string; by: string; mine: boolean }[];
  comments: { id: string; by: string; mine: boolean; text: string; recording: string | null; at: string }[];
};
