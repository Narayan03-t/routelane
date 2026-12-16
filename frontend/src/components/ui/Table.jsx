export function Table({ children }) {
  return (
    <div className="rl-table-wrap">
      <table className="rl-table">{children}</table>
    </div>
  );
}

export function TableHead({ children }) {
  return <thead>{children}</thead>;
}

export function TableBody({ children }) {
  return <tbody>{children}</tbody>;
}

export function TableRow({ children, className = "", onClick, ...rest }) {
  return (
    <tr
      className={`${onClick ? "clickable" : ""} ${className}`.trim()}
      onClick={onClick}
      {...rest}
    >
      {children}
    </tr>
  );
}

export function TableHeaderCell({ children, className = "" }) {
  return <th className={className}>{children}</th>;
}

export function TableCell({ children, className = "", colSpan, title }) {
  return (
    <td className={className} colSpan={colSpan} title={title}>
      {children}
    </td>
  );
}
