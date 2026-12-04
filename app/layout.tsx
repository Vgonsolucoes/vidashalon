import "./globals.css";
import "./platform.css";
export const metadata = {
  title: "Vida Shalom | Desenvolvimento humano",
  description: "Autoconhecimento, desenvolvimento humano e saúde emocional.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
