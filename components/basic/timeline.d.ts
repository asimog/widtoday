declare module "react-vertical-timeline-component" {
  import type { CSSProperties, ReactNode } from "react";
  export function VerticalTimeline(props: { animate?: boolean; className?: string; layout?: "1-column-left" | "1-column-right" | "2-columns"; lineColor?: string; children: ReactNode }): ReactNode;
  export function VerticalTimelineElement(props: {
    className?: string; date?: ReactNode; dateClassName?: string; icon?: ReactNode; iconStyle?: CSSProperties; contentStyle?: CSSProperties; contentArrowStyle?: CSSProperties; visible?: boolean; children?: ReactNode;
  }): ReactNode;
}
