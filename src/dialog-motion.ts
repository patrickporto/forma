// Keep the modal in the top layer until its exit finishes so focus stays trapped.
export function dismissDialog(
  dialog: HTMLDialogElement | null,
  after?: () => void,
) {
  if (!dialog?.open || dialog.hasAttribute("data-closing")) return;
  const finish = () => {
    dialog.close();
    delete dialog.dataset.closing;
    after?.();
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return;
  }
  dialog.dataset.closing = "";
  const exit = dialog
    .getAnimations?.()
    .find(
      (animation) =>
        "animationName" in animation &&
        animation.animationName === "dialogExit",
    );
  if (!exit) {
    finish();
    return;
  }
  void exit.finished.then(finish, finish);
}

export function cancelDialog(event: {
  preventDefault: () => void;
  currentTarget: HTMLDialogElement;
}) {
  event.preventDefault();
  dismissDialog(event.currentTarget);
}

export function toggleDisclosure(event: {
  currentTarget: HTMLElement;
  preventDefault(): void;
}) {
  const section = event.currentTarget.parentElement;
  if (
    !(section instanceof HTMLDetailsElement) ||
    !section.animate ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  event.preventDefault();
  const opening = !section.open || section.hasAttribute("data-collapsing");
  const from = section.getBoundingClientRect().height;
  section
    .getAnimations()
    .find((a) => a.id === "disclosure")
    ?.cancel();
  section.toggleAttribute("data-collapsing", !opening);
  section.open = opening;
  const to = section.offsetHeight;
  section.open = true;
  const animation = section.animate(
    [
      { height: from + "px", overflow: "hidden" },
      { height: to + "px", overflow: "hidden" },
    ],
    { id: "disclosure", duration: 220, easing: "cubic-bezier(.22,1,.36,1)" },
  );
  animation.onfinish = () => {
    section.open = opening;
    section.removeAttribute("data-collapsing");
  };
}
