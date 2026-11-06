import type { z } from "zod";
import type { WHOLE_LEARNER_PAYLOAD_SCHEMAS, WHOLE_LEARNER_VALUE_SCHEMAS, WholeLearnerSchema } from "@aivo/lesson-shell/client";

export type Payload<S extends WholeLearnerSchema> = z.infer<(typeof WHOLE_LEARNER_PAYLOAD_SCHEMAS)[S]>;
export type Value<S extends WholeLearnerSchema> = z.infer<(typeof WHOLE_LEARNER_VALUE_SCHEMAS)[S]>;
