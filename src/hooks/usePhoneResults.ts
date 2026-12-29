import { useEffect, useRef } from "react";
import { followPhoneCalls, type PhoneAnswers } from "@/lib/client/phone-results";

/** Brings phone interviews back as scorecards while the app is open. */
export function usePhoneResults(score: (answers: PhoneAnswers) => Promise<unknown>): void {
  const scoreRef = useRef(score);
  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    const controller = new AbortController();
    void followPhoneCalls(controller.signal, (answers) => scoreRef.current(answers));
    return () => controller.abort();
  }, []);
}
