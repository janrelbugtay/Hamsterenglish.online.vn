import React from "react";
import { ViewState } from "../types";
import { Sumo } from "./Sumo";

export function PushWars({
  onViewChange,
  initialGame,
}: {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}) {
  return (
    <Sumo
      onViewChange={onViewChange}
      initialGame={initialGame}
      variant="push-wars"
    />
  );
}
