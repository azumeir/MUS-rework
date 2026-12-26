export const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export const COPY_FAILED = 'Your browser blocked copying. Select the text and copy it yourself.';
