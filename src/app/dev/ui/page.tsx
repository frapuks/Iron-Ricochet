import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SubmitHint } from "@/components/submit-hint";

export default function UiShowcase() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto flex max-w-[390px] flex-col gap-8 px-5 py-8">
      <h1 className="font-serif text-4xl font-medium">Charte graphique</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">Boutons</h2>
        <Button size="lg">Principal (lg)</Button>
        <Button size="md">Principal (md)</Button>
        <Button size="sm">Principal (sm)</Button>
        <Button variant="soft">Doux</Button>
        <Button variant="ghost">Discret</Button>
        <Button disabled>Désactivé</Button>
        <SubmitHint>Écris au moins 3 caractères.</SubmitHint>
        <Button asChild variant="soft">
          <a href="#">Lien en bouton</a>
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">Champs</h2>
        <Label htmlFor="email">Ton email</Label>
        <Input id="email" type="email" placeholder="prenom@exemple.fr" />
        <Label htmlFor="story">Ton récit</Label>
        <Textarea id="story" placeholder="Raconte la bonne action…" />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">Carte et badges</h2>
        <Card>
          <p className="font-serif text-xl italic">Une bonne action, racontée.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge variant="primary">Primary</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="tertiary">Tertiary</Badge>
            <Badge variant="soft">Soft</Badge>
          </div>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">Interrupteurs</h2>
        <div className="flex items-center justify-between">
          <span>Désactivé</span>
          <Switch aria-label="Désactivé" />
        </div>
        <div className="flex items-center justify-between">
          <span>Activé</span>
          <Switch aria-label="Activé" defaultChecked />
        </div>
      </section>
    </main>
  );
}
