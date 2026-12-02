"use client";

import { useSyncExternalStore } from "react";
import { foreignZoneName } from "./datetime";

const noop = () => () => {};

/** 這台裝置的鐘點跟邀請時區不同時，回傳時區名稱；伺服器渲染與同時區時回傳 null */
export function useForeignZone(locale: string, timeZone: string) {
  return useSyncExternalStore(
    noop,
    () => foreignZoneName(locale, timeZone),
    () => null,
  );
}
