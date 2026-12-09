/** Her gezinmede yeniden bağlanır: sayfa içeriği yumuşak bir girişle gelir (başlık/menü sabit kalır). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
