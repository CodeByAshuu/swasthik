import { useEffect, useState } from "react";
import { fetchAuthorizedDocumentBlob, getApiErrorMessage } from "../../services/api";

export default function PrivateDocumentModal({ documentItem, onClose }) {
  const [state, setState] = useState({ loadedFor: "", url: null, contentType: "", error: "" });

  useEffect(() => {
    if (!documentItem) return undefined;
    let revoked = false;
    let createdUrl = null;

    fetchAuthorizedDocumentBlob(documentItem.download_url)
      .then(({ objectUrl, contentType }) => {
        if (revoked) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        createdUrl = objectUrl;
        setState({ loadedFor: documentItem.download_url, url: objectUrl, contentType, error: "" });
      })
      .catch((err) => {
        if (!revoked) {
          setState({
            loadedFor: documentItem.download_url,
            url: null,
            contentType: "",
            error: getApiErrorMessage(err, "Unable to open private document."),
          });
        }
      });

    return () => {
      revoked = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [documentItem]);

  if (!documentItem) return null;
  const isLoading = state.loadedFor !== documentItem.download_url;

  return (
    <div
      className="fixed inset-0 z-50 bg-inverse-surface/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-lg">
        <header className="flex items-center justify-between gap-3 px-6 py-3.5 border-b border-outline-variant bg-surface-container-low">
          <div className="min-w-0">
            <h3 className="font-headline text-title-md text-on-surface truncate">
              {documentItem.original_filename}
            </h3>
            <p className="font-label text-label-md text-on-surface-variant">
              Encrypted Private Viewer • {documentItem.doc_category}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {state.url && (
              <a
                href={state.url}
                download={documentItem.original_filename}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary text-on-primary font-label text-label-md"
              >
                <span className="material-symbols-outlined text-title-md">download</span>
                Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-surface-container text-on-surface cursor-pointer"
              aria-label="Close document viewer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 bg-surface flex items-center justify-center min-h-[360px]">
          {isLoading && (
            <p className="font-body text-body-md text-on-surface-variant">
              Decrypting authorized document...
            </p>
          )}
          {!isLoading && state.error && (
            <div className="p-4 rounded-md bg-error-container text-on-error-container font-body text-body-md">
              {state.error}
            </div>
          )}
          {!isLoading && !state.error && state.url && (
            state.contentType.includes("pdf") ? (
              <iframe
                src={state.url}
                title={documentItem.original_filename}
                className="w-full h-[65vh] rounded-md border border-outline-variant"
              />
            ) : (
              <img
                src={state.url}
                alt={documentItem.original_filename}
                className="max-w-full max-h-[68vh] rounded-md border border-outline-variant object-contain"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
