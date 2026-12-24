import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** 이름 글자: 더블클릭(폰은 두 번 탭)하면 그 자리에서 수정. Enter·바깥 클릭 = 저장, Esc = 취소
 *  onOpen: 한 번 누르면 열리는 줄에서, 더블클릭인지 잠깐 기다렸다가 염 */
export function EditTitle({ value, empty, prefix, onSave, onOpen, disabled }: {
  value: string; empty?: string; prefix?: string; onSave: (v: string) => void; onOpen?: () => void; disabled?: boolean;
}) {
  const [edit, setEdit] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef(0), done = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  // 바로 커서가 들어가야 곧장 치는 글자가 안 빠지고, 폰에서 키보드가 뜸
  useLayoutEffect(() => { if (edit) { input.current?.focus(); input.current?.select(); } }, [edit]);

  const shown = value || empty || '';
  if (disabled) return <>{prefix}{shown}</>;
  if (edit) {
    const close = (save: boolean) => {
      if (done.current) return;
      done.current = true;
      const v = (input.current?.value ?? '').trim();
      if (save && v && v !== value) onSave(v);
      setEdit(false);
    };
    const stop = (e: Event) => e.stopPropagation();
    return (
      <span class="ed-title-on" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} onDblClick={stop} onPointerDown={stop}>
        {prefix}
        <input ref={input} class="ed-title-in" defaultValue={value} aria-label="이름 수정" onBlur={() => close(true)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.isComposing) return; // 한글 조합 중 Enter
            if (e.key === 'Enter') close(true); else if (e.key === 'Escape') close(false);
          }} />
      </span>
    );
  }
  return (
    <span class="ed-title" title="더블클릭하면 이름 수정"
      onClick={(e) => {
        if (!onOpen || e.shiftKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault(); e.stopPropagation();
        clearTimeout(timer.current);
        if (e.detail < 2) timer.current = window.setTimeout(onOpen, 260);
      }}
      onDblClick={(e) => {
        e.preventDefault(); e.stopPropagation();
        clearTimeout(timer.current); done.current = false; setEdit(true);
      }}>{prefix}{shown}</span>
  );
}
