"""Optional FP32 CPU acceleration for EasyOCR's convolutional networks."""
import os

import torch


class CompiledNetwork(torch.nn.Module):
    def __init__(self, ov, core, network, channels, threads):
        super().__init__()
        model = ov.convert_model(
            network.eval(), example_input=torch.zeros(1, channels, 64, 128),
            input=[1, channels, -1, -1],
        )
        # EasyOCR's CRAFT caller unpacks two outputs but only reads the score
        # map. Avoid materializing the 32-channel feature map for every page.
        self.scores_only = channels == 3 and len(model.outputs) == 2
        if self.scores_only:
            model.remove_result(model.get_results()[1])
        self.compiled = core.compile_model(model, "CPU", {
            "INFERENCE_PRECISION_HINT": "f32",
            "NUM_STREAMS": "1",
            "INFERENCE_NUM_THREADS": str(threads),
        })

    def forward(self, image):
        result = self.compiled(image.numpy(), share_inputs=True)
        if self.scores_only:
            return torch.from_numpy(result[0]), None
        outputs = [torch.from_numpy(result[i]) for i in range(len(result))]
        return outputs[0] if len(outputs) == 1 else outputs


def accelerate(reader, threads):
    os.environ.setdefault("OPENVINO_TELEMETRY_OPTOUT", "1")
    import openvino as ov

    core = ov.Core()
    detector = CompiledNetwork(ov, core, reader.detector, 3, threads)
    features = CompiledNetwork(ov, core, reader.recognizer.FeatureExtraction, 1, threads)
    # Keep EasyOCR's sequence model, language dictionaries and both decoders.
    # Replace the original modules only after both conversions succeed.
    reader.detector = detector
    reader.recognizer.FeatureExtraction = features
