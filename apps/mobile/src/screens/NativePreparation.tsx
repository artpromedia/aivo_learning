import * as React from "react";
import { useRouteIntent } from "@mobile/AppContext";
import { NativePreparation as NativePreparationImpl } from "../preparation/NativePreparation";

export interface NativePreparationScreenProps {
  token?: string;
  close?: () => void;
  authenticate?: (create: boolean) => void;
}

export function NativePreparation({
  token,
  close,
  authenticate,
}: NativePreparationScreenProps) {
  const intent = useRouteIntent("discovery-preparation");
  const learnerId = intent?.params.learnerId;
  const source = intent?.query.source;
  void learnerId;
  void source;
  return (
    <NativePreparationImpl
      token={token}
      close={close}
      authenticate={authenticate}
    />
  );
}
