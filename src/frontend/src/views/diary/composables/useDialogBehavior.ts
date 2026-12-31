import { nextTick, onBeforeUnmount, onMounted } from "vue";
import type { Ref } from "vue";

// Khóa cuộn, giữ Tab trong modal và trả focus về nút mở khi đóng.
export function useDialogBehavior<T extends HTMLElement, F extends HTMLElement = HTMLElement>(dialogRef: Ref<T | null>, close: () => void, canClose: () => boolean = () => true, initialFocusRef: Ref<F | null> | null = null) {
  let oldOverflow = "";
  let opener: HTMLElement | null = null;

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      if (canClose()) {
        event.preventDefault();
        close();
      }
      return;
    }
    if (event.key !== "Tab" || !dialogRef.value) return;
    const focusable = [...dialogRef.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )].filter((element) => element.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      dialogRef.value.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialogRef.value.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialogRef.value.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  onMounted(async () => {
    opener = document.activeElement as HTMLElement | null;
    oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeydown);
    await nextTick();
    (initialFocusRef?.value || dialogRef.value?.querySelector('button:not([disabled])') || dialogRef.value)?.focus();
  });

  onBeforeUnmount(() => {
    document.removeEventListener("keydown", handleKeydown);
    document.body.style.overflow = oldOverflow;
    nextTick(() => {
      if (!document.querySelector('[aria-modal="true"]') && opener?.isConnected) opener.focus();
    });
  });
}
