import { useEffect, useMemo, useRef, useState } from "react";
import { createAutosaver } from "../utils/autosaver.js";

// const { value, setValue, status, flush } = useAutosave(initial, (v) => api.save(v));
// Saves ~1s after the last edit, on blur (call flush) and when the component unmounts,
// so switching section or month never loses text.
export function useAutosave(initial, save, { delay = 1000, isEqual } = {}) {
  const [value, setValueState] = useState(initial);
  const [status, setStatus] = useState("idle");
  const saveRef = useRef(save);
  saveRef.current = save;

  const saver = useMemo(
    () => createAutosaver({ initial, save: (v) => saveRef.current(v), onStatus: setStatus, delay, isEqual }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => () => void saver.flush(), [saver]);

  const setValue = (v) => {
    setValueState(v);
    saver.change(v);
  };
  return { value, setValue, status, flush: saver.flush };
}
