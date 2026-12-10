import type { ReactNode } from "react";
import workspace from "../dashboard-workspace.module.css";
import styles from "./WorkspaceSummary.module.css";

type Props = {
  title: string;
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export default function WorkspaceSummary({ title, titleId, description, actions, className }: Props) {
  return (
    <header className={[workspace.overviewHeader, styles.summary, className].filter(Boolean).join(" ")}>
      <div className={workspace.overviewHeading}>
        <h1 id={titleId}>{title}</h1>
        {description != null && <p className={workspace.overviewMeta}>{description}</p>}
      </div>
      {actions != null && <div className={workspace.overviewActions}>{actions}</div>}
    </header>
  );
}
