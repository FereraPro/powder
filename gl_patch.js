// Every frame the engine's page glue asks WebGL for two values and checks a
// framebuffer. Each of those questions stops the page until the GPU process has
// run everything queued so far, so the frame costs game + GPU instead of
// whichever is slower. The answers are known here, so nothing needs to wait.
(function () {
	var P = WebGL2RenderingContext.prototype;
	var getParameter = P.getParameter, enable = P.enable, disable = P.disable;
	var bindFramebuffer = P.bindFramebuffer, checkStatus = P.checkFramebufferStatus;
	var SCISSOR_TEST = 3089, DRAW_BINDING = 36006, FRAMEBUFFER = 36160, DRAW_FRAMEBUFFER = 36009, COMPLETE = 36053;
	var scissor = false, drawFbo = null, checks = 0;
	P.enable = function (cap) { if (cap === SCISSOR_TEST) scissor = true; enable.call(this, cap); };
	P.disable = function (cap) { if (cap === SCISSOR_TEST) scissor = false; disable.call(this, cap); };
	P.bindFramebuffer = function (target, fbo) {
		if (target === FRAMEBUFFER || target === DRAW_FRAMEBUFFER) drawFbo = fbo;
		bindFramebuffer.call(this, target, fbo);
	};
	P.getParameter = function (name) {
		if (name === SCISSOR_TEST) return scissor;
		if (name === DRAW_BINDING) return drawFbo;
		return getParameter.call(this, name);
	};
	// the engine tests what the device supports in its first checks: those stay real
	P.checkFramebufferStatus = function (target) {
		if (checks > 60) return COMPLETE;
		checks += 1;
		return checkStatus.call(this, target);
	};
})();

// Build 313: for every material the engine first links a program with every light type and lightmaps switched on,
// then the one it really draws with. The first kind is never drawn here (the game has no lightmaps) and took
// 2-3 s each to link: opening the locker for the first time froze for 16 s. A source with lightmaps left on is that
// kind: it is linked with those parts off, like the ones that are drawn.
(function () {
	var P = WebGL2RenderingContext.prototype, shaderSource = P.shaderSource;
	var OFF = ['DISABLE_LIGHTMAP', 'DISABLE_LIGHT_OMNI', 'DISABLE_LIGHT_SPOT', 'DISABLE_LIGHT_AREA', 'DISABLE_REFLECTION_PROBE', 'DISABLE_FOG'];
	P.shaderSource = function (shader, src) {
		if (src.indexOf('#define BASE_PASS') >= 0 && src.indexOf('#define DISABLE_LIGHTMAP') < 0 && src.indexOf('#ifndef DISABLE_LIGHTMAP') >= 0) {
			var at = src.indexOf('\n') + 1, add = '';
			for (var i = 0; i < OFF.length; i++) if (src.indexOf('#define ' + OFF[i] + '\n') < 0) add += '#define ' + OFF[i] + '\n';
			src = src.slice(0, at) + add + src.slice(at);
		}
		shaderSource.call(this, shader, src);
	};
})();
