export type CabinetMember = {
  id: string;
  name: string;
  title: string;
  priority: number;
};

export const CABINET: CabinetMember[] = [
  { id: "kid-1", name: "Kid 1", title: "Secretary of Pillow Forts", priority: 600 },
  { id: "kid-2", name: "Kid 2", title: "Deputy Secretary of Snacks", priority: 500 },
  { id: "dog", name: "Biscuit the Dog", title: "Head of the Secret Service", priority: 300 },
  { id: "grandma", name: "Grandma", title: "Senior Advisor for Pancakes", priority: 200 },
  { id: "mom", name: "Mom", title: "The First Lady", priority: 100 },
  { id: "dad", name: "Dad", title: "Secretary of the Couch", priority: 0 },
];

export const memberById = (id: string) => CABINET.find((m) => m.id === id);
