export default function Forbidden() {
  return (
    <main className="mx-auto max-w-md flex-1 px-4 py-16">
      <h1 className="text-2xl font-semibold">Brak uprawnień</h1>
      <p className="mt-2 text-muted-foreground">
        To konto nie ma roli wymaganej do tego panelu. Role nadaje administrator.
      </p>
    </main>
  );
}
