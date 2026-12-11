import s from "./Command.module.css";

const devices: Record<string, React.ReactNode> = {
  security: <><path d="M74 15L107 28V51C107 75 91 89 74 98C57 89 41 75 41 51V28Z"/><path d="M74 26L97 35V51Q97 75 74 86Q51 75 51 51V35Z"/><path strokeWidth="3" d="M74 41V57M74 63V66"/></>,
  jobs: <><path d="M29 70L74 45L119 70L74 95Z"/><path d="M29 54L74 29L119 54L74 79Z"/><path d="M29 38L74 13L119 38L74 63Z"/><path d="M55 38L74 27L93 38L74 49Z"/></>,
  billing: <><path d="M40 48L92 22L113 35V82L61 102L40 90Z"/><path d="M53 33L92 15V66L53 83Z"/><path d="M61 43L83 33M61 52L77 45M61 61L71 57"/><path d="M40 48L61 60L113 35V82L61 102L40 90ZM61 60V102"/><path d="M95 61L113 53V68L95 76Q83 74 95 61Z"/></>,
  seats: <><path d="M37 28L72 12L102 25L67 41ZM37 28V68L67 82L102 66V25L67 41V82"/><path d="M61 67L97 51L119 62L83 79Z M61 67V84L83 95L119 78V62L83 79V95"/></>,
  support: <><path d="M26 28H96V70H56L38 84V70H26Z"/><path d="M52 48H118V88H108V99L93 88H52Z"/><path d="M66 63H103M66 74H87"/></>,
  emails: <><rect x="30" y="25" width="86" height="61" rx="5"/><path d="M32 28L73 62L114 28M32 83L60 52M114 83L86 52"/></>,
  content: <><path d="M39 20H96V90H39Z"/><path d="M51 31H108V101H51Z"/><path d="M65 48H94M65 59H88M65 70H78"/></>,
  tenants: <><path d="M30 44L74 20L118 44L74 68Z"/><path d="M36 48V83L74 103L112 83V48L74 68V103M49 56V90M61 62V96M87 62V96M100 56V89"/></>,
};

export function Emblem({ href }: { href: string }) {
  const name = href.split("?")[0].split("/")[2];
  return <svg className={s.emblem} aria-hidden="true" viewBox="0 0 148 118" fill="none" stroke="currentColor">
    <g opacity=".38" strokeWidth=".65">
      {[18,30,42,54,66,78].map(r => <circle key={r} cx="74" cy="57" r={r} strokeDasharray={r===54 ? "2 3" : "none"}/>)}
      <path d="M1 57H147M74 1V118M17 0L131 114M17 114L131 0" strokeDasharray="3 4"/>
    </g>
    <path d="M9 57H19M129 57H139M74 1V9M74 105V115"/>
    <g strokeWidth="1.65" fill="var(--card)" strokeLinejoin="round">{devices[name] ?? devices.jobs}</g>
  </svg>;
}
