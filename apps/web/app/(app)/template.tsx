/** O Next volta a montar o template em cada navegação: cada página entra com um fade curto. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
