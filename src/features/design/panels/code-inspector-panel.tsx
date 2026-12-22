import { Button } from "skytrack-ui/button";
import { CodeBlock, CodeBlockActions, CodeBlockHeader, CodeBlockTitle } from "skytrack-ui/code-block";
import { AppSelect } from "@/ui/components/app-select";
import { MissionCodeEditor, PythonEditor } from "./python-editor";
import { InspectorSubpageFooter } from "@/ui/layout/inspector-subpage-layout";

export interface CodeInspectorPanelProps {
  codeLang: "python" | "json";
  codeDraft: string;
  jsonDraft: string;
  jsonError: string | null;
  onCodeLangChange: (lang: "python" | "json") => void;
  onCodeDraftChange: (text: string) => void;
  onJsonDraftChange: (text: string) => void;
  onApplyJson: () => void;
  onExportJson: () => void;
}

export default function CodeInspectorPanel({
  codeLang,
  codeDraft,
  jsonDraft,
  jsonError,
  onCodeLangChange,
  onCodeDraftChange,
  onJsonDraftChange,
  onApplyJson,
  onExportJson,
}: CodeInspectorPanelProps) {
  return (
    <section
      className="ms-code-inspector flex flex-1 min-h-0 min-w-0 overflow-hidden bg-card"
      aria-label="Mission script"
    >
      <CodeBlock className="flex flex-1 min-h-0 min-w-0 border-0 rounded-none">
        <CodeBlockHeader className="shrink-0 bg-card gap-3 py-3" data-testid="ms-python-head">
          <CodeBlockTitle className="h6">{codeLang === "json" ? "Mission JSON" : "Mission script"}</CodeBlockTitle>
          <CodeBlockActions className="gap-2" role="group" aria-label="Mission script actions">
            <AppSelect<"python" | "json">
              items={[
                { value: "python", label: "Python" },
                { value: "json", label: "JSON" },
              ]}
              value={codeLang}
              onValueChange={onCodeLangChange}
              ariaLabel="Code language"
              triggerClassName="w-32"
              align="end"
            />
          </CodeBlockActions>
        </CodeBlockHeader>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {codeLang === "json" ? (
            <>
              <MissionCodeEditor
                language="json"
                value={jsonDraft}
                onChange={onJsonDraftChange}
                ariaDescribedBy={jsonError ? "ms-json-error" : undefined}
                ariaInvalid={Boolean(jsonError)}
              />
              {jsonError ? (
                <p
                  className="ms-issue m-0 text-xs leading-[1.5] border border-border rounded-(--radius) py-1.5 px-2 bg-card [&.is-error]:border-(--destructive) [&.is-error]:text-(--destructive) [&.is-warning]:border-(--border) [&.is-warning]:text-muted-foreground [&.is-ok]:border-(--primary) is-error"
                  role="alert"
                  id="ms-json-error"
                >
                  {jsonError}
                </p>
              ) : null}
              <InspectorSubpageFooter className="shrink-0 flex-row">
                <Button variant="outline" onClick={onExportJson} aria-label="Refresh Mission JSON from current mission">
                  Refresh from mission
                </Button>
                <Button variant="default" onClick={onApplyJson} aria-label="Apply Mission JSON to visual mission">
                  Apply JSON
                </Button>
              </InspectorSubpageFooter>
            </>
          ) : (
            <>
              <PythonEditor value={codeDraft} onChange={onCodeDraftChange} />
              {/* <p className="ms-python-limit m-0 py-1.75 px-2.5 border-t border-t-border text-muted-foreground text-[0.6875rem] leading-[1.4]" id="ms-code-limit">
              Local draft only. Python does not execute or update the visual
              route. Mission save does not include this draft.
            </p> */}
            </>
          )}
        </div>
      </CodeBlock>
    </section>
  );
}
