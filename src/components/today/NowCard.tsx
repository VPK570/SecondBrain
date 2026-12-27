"use client";

import type { ReactNode } from "react";
import { Hero, kinds, SearchButton, TimeRing } from "@/components/retro";
import { clock } from "@/lib/taskWhen";
import { NowButtons, useNowInfo, type NowProps } from "./now";

/** The dark card at the top of the phone's Today: what is on now or next, and what to do about it. */
export function NowCard(props: NowProps) {
  const { now, hop, onOpen } = props;
  const info = useNowInfo(props);
  const { label, title, detail, item, kind, next } = info;

  const titleText = <span className="line-clamp-3 break-words">{title}</span>;
  return (
    <Hero>
      <div className="flex items-center justify-between font-pixel text-[19px] leading-[1.2]">
        <span className="-ml-2 bg-bg px-2 py-[3px]">
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" }).replace(",", "")}, {clock(now)}
        </span>
        <SearchButton className="bg-bg" />
      </div>

      <div className="grid min-h-[148px] grid-cols-[minmax(0,1fr)_148px] items-center gap-2">
        <div>
          <p className="font-pixel text-[19px] leading-[1.2] text-task-ink">{label}</p>
          <h1 className="mb-1.5 mt-[3px] font-title text-[clamp(32px,9.4vw,38px)] leading-[1.06]">
            {item ? (
              <button type="button" onClick={() => onOpen(item)} className="block w-full text-left uppercase">
                {titleText}
              </button>
            ) : (
              titleText
            )}
          </h1>
          {detail && <p className="font-pixel text-pixel-lg">{detail}</p>}
        </div>
        <TimeRing
          fraction={info.fraction}
          mon={kinds[kind].mon}
          hop={hop}
          label={`Say hello to ${kinds[kind].monName}`}
          onPoke={info.poke}
        />
      </div>

      <div className="mx-[3px] mt-3 flex flex-wrap gap-3 empty:hidden">
        <NowButtons {...props} info={info} />
      </div>

      <TalkBox who={kinds[kind].monName} onOpen={next && !info.poked ? () => onOpen(next) : undefined}>
        {info.line}
      </TalkBox>
    </Hero>
  );
}

function TalkBox({ who, onOpen, children }: { who: string; onOpen?: () => void; children: ReactNode }) {
  const look =
    "pixel-box pixel-task mx-[3px] mt-4 block min-h-[46px] w-[calc(100%-6px)] bg-white px-3 py-[9px] text-left font-pixel text-[19px] leading-[1.3] text-on-fill";
  const text = (
    <span className="line-clamp-2 break-words">
      {who}: {children}
    </span>
  );
  if (!onOpen) return <p className={look}>{text}</p>;
  return (
    <button type="button" onClick={onOpen} className={look}>
      {text}
    </button>
  );
}
