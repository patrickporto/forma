import { RepeatModel, type RepeatChoice } from "./repeat-model";
import {ReferenceButton} from "./reference-picker";
import {PresetChoices,useStyles} from "./style-ui";
import {blend} from "./style-presets";
import {Palette,Video} from "lucide-react";
import { CreationPopover, useCreationPopover } from "./creation-popover";
import { ImageDownload } from "./image-download";
import { copyValue } from "./clipboard";
import { BatchOptions } from "./image-lab";

import { ImagePicker } from "./image-picker";
import { tr } from "./i18n";
import { useState } from "react";
import { motion } from "motion/react";
import {
  Check,
  ChevronDown,
  X,
  ImagePlus,
  Sparkles,
  Brush,
  RefreshCw,
  Expand,
  Copy,
} from "lucide-react";
import { ratios, styles, type ImageOptions } from "./image-options";
import {styleLabels} from "./style-ui";
import { rise, reveal, useQuiet } from "./motion";
import { Art } from "./art";
import { showError } from "./dialog";
import "./image-ui.css";

function Sample({ index }: { index: number }) {
  return (
    <span aria-hidden className={"styleSample sample" + index}>
      {index === 0 ? (
        <Sparkles />
      ) : index === 2 ? (
        <Art n={2} />
      ) : index === 4 ? (
        <Art n={1} />
      ) : index === 3 ? (
        <Art n={0} />
      ) : index === 6 ? (
        <svg viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice">
          <path fill="#f6c691" d="M0 0h120v72H0z" />
          <path fill="#fa805a" d="M0 32h120v28H0z" />
          <path fill="#ffefaa" d="M76 12h16v4h4v16h-4v4H76v-4h-4V16h4z" />
          <path
            fill="#754673"
            d="M0 32h12v-4h8v-8h8v8h8v8h8v8h16v8h24v-4h8v-8h8v-4h20v36H0z"
          />
          <path
            fill="#352b50"
            d="M0 44h12v8h12v4h16v4h20v4h28v-8h12v-8h20v24H0z"
          />
        </svg>
      ) : (
        <span />
      )}
    </span>
  );
}
type OptionProps = {
  video?:boolean;
  upload: (files: File[]) => Promise<string[]>;
  value: ImageOptions;
  change: (next?: ImageOptions) => void;
};
export function ImageOptionsBar({ value, change, upload, video }: OptionProps) {
  const pop = useCreationPopover();
  const list=useStyles();
  const selected=list.filter(p=>value.presets?.some(r=>r.id===p.id)).sort((a,b)=>(value.presets?.findIndex(r=>r.id===a.id)??0)-(value.presets?.findIndex(r=>r.id===b.id)??0));
  const profile=blend(selected,value.intensity);

  const [style, tab] = useState(true);
  const title = style ? tr("Image style") : tr("Aspect ratio");
  function open(styles: boolean, target: HTMLElement) {
    tab(styles);
    pop.toggle(target);
  }
  return (
    <>
      <motion.div
        className="creationOptions"
        {...rise}
        exit={{ opacity: 0, y: -4 }}
      >
        <button
          className="creationExit"
          aria-label={video?tr("Remove"):tr("Exit image mode")}
          onClick={() => change()}
        >
          {video?<Video/>:<ImagePlus />}
          <span>{video?tr("Create video"):tr("Create image")}</span>
          <X />
        </button>
        <ReferenceButton value={value} change={change} upload={upload}/>
        {!video&&<>
        <BatchOptions value={value} change={change} />
        <ImagePicker
          value={value.profile??profile}
          presetFor={selected.length ? model=>blend(selected,value.intensity,model) : undefined}
          change={(profile) => change({ ...value, profile })}
        />
        <button
          aria-label={tr("Aspect ratio")}
          aria-haspopup="dialog"
          aria-expanded={!!pop.anchor && !style}
          onClick={(e) => open(false, e.currentTarget)}
        >
          <span
            className="ratioGlyph"
            style={ratioSize(value.aspectRatio, 15)}
          />
          {value.aspectRatio}
          <ChevronDown />
        </button>
        <button
          className="styleTrigger"
          aria-label={tr("Image style")}
          aria-haspopup="dialog"
          aria-expanded={!!pop.anchor && style}
          onClick={(e) => open(true, e.currentTarget)}
        >
          {selected.length?<Palette/>:<Sample index={Object.keys(styles).indexOf(value.style)} />}
          <span>{selected.length?selected.map(p=>p.name).join(" + "):styleLabels[value.style]}</span>
          <ChevronDown />
        </button>
        </>}
      </motion.div>
      <CreationPopover {...pop} className="visualOptions" label={title}>
        <section>
          <header>
            <h2>{title}</h2>
            <button aria-label={tr("Close")} onClick={() => pop.hide()}>
              <X />
            </button>
          </header>
          {style&&<PresetChoices list={list} value={value} change={change}/> }
          <div key={title} className={style ? "styleChoices" : "ratioChoices"}>
            {(style ? Object.keys(styles) : ratios).map((option, i) => {
              const selected =
                option === (style ? value.style : value.aspectRatio) && (!style||!value.presets?.length);
              const label = style
                ? styleLabels[option as ImageOptions["style"]]
                : option;
              return (
                <motion.button
                  key={option}
                  {...reveal(i)}
                  aria-label={label}
                  aria-pressed={selected}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    const mapped=style&&option!=="auto"?list.find(p=>p.baseStyle===option):undefined;
                    change({
                      ...value,
                      ...(style?{presets:mapped?[{id:mapped.id,version:mapped.version}]:undefined,intensity:1,profile:undefined,aspectRatio:mapped?.ratio||value.aspectRatio}:{}),
                      [style ? "style" : "aspectRatio"]: option,
                    });
                    pop.hide();
                  }}
                >
                  {style ? (
                    <Sample index={i} />
                  ) : (
                    <span
                      className="ratioGlyph"
                      style={ratioSize(option, 32)}
                    />
                  )}
                  {label}
                  {selected && <Check />}
                </motion.button>
              );
            })}
          </div>
        </section>
      </CreationPopover>
    </>
  );
}
function ratioSize(r: string, size: number) {
  const [w, h] = r.split(":").map(Number);
  return {
    width: (size * w) / Math.max(w, h),
    height: (size * h) / Math.max(w, h),
  };
}
export function Picture({
  saveStyle,
  imageId,
  edit,
  prompt,
  recipe,
  activity,
  regenerate,
}: {
  saveStyle?: () => void;
  activity?: React.ReactNode;
  recipe?: import("./images").Task;
  regenerate: (seed: number, model: RepeatChoice) => Promise<void>;
  imageId: string;
  edit: () => void;
  prompt?: string;
}) {
  const quiet = useQuiet();
  const [copied, copy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [choosing, choose] = useState(false);
  const [model, setModel] = useState<RepeatChoice>({});
  const canRepeat =
    recipe &&
    recipe.op !== "upscale_image" &&
    !recipe.cutout &&
    !recipe.composite &&
    !recipe.plate;
  const repeatLabel = tr("Regenerate with a new seed");
  return (
    <div className="pictureCard">
      <button
        className="photo"
        onClick={edit}
        aria-label={tr("Open in canvas")}
      >
        <motion.img
          src={"/image/" + imageId}
          alt={tr("Open in canvas")}
          initial={quiet ? false : { opacity: 0, scale: 1.025 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.38 }}
        />
        <span className="pictureZoom">
          <Expand />
        </span>
      </button>
      <div
        className="pictureActions responseControls"
        role="group"
        aria-label={tr("Image actions")}
      >
        <button
          onClick={edit}
          aria-label={tr("Edit image")}
          title={tr("Edit image")}
        >
          <Brush />
          <span>{tr("Edit image")}</span>
        </button>
        {saveStyle && canRepeat && (
          <button
            title={tr("Save as style")}
            aria-label={tr("Save as style")}
            onClick={saveStyle}
          >
            <Palette />
          </button>
        )}
        {canRepeat && (
          <motion.button
            type="button"
            aria-label={repeatLabel}
            title={repeatLabel}
            disabled={submitting}
            aria-busy={submitting}
            whileTap={quiet ? undefined : { scale: 0.9 }}
            aria-expanded={choosing}
            onClick={() => {
              setModel({});
              choose(!choosing);
            }}
          >
            <RefreshCw />
          </motion.button>
        )}
        {prompt && (
          <button
            aria-label={tr("Copy description")}
            title={tr("Copy description")}
            onClick={async () => {
              try {
                if (!(await copyValue(prompt))) return;
                copy(true);
                setTimeout(() => copy(false), 1600);
              } catch (e) {
                void showError(e);
              }
            }}
          >
            {copied ? <Check /> : <Copy />}
          </button>
        )}
        <ImageDownload id={imageId} />
        {activity}
      </div>
      {choosing && canRepeat && (
        <fieldset
          className="repeatPanel"
          disabled={submitting}
          onKeyDown={(e) => {
            if (e.key === "Escape") choose(false);
          }}
        >
          <RepeatModel task={recipe} value={model} change={setModel} />
          <button type="button" onClick={() => choose(false)}>
            {tr("Cancel")}
          </button>
          <button
            type="button"
            className="dark"
            onClick={async () => {
              setSubmitting(true);
              const seed = Math.floor(Math.random() * 1e12);
              try {
                await regenerate(
                  seed === recipe.seed ? (seed + 1) % 1e12 : seed,
                  model,
                );
                choose(false);
              } catch (error) {
                void showError(error);
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {tr("Regenerate")}
          </button>
        </fieldset>
      )}
    </div>
  );
}
